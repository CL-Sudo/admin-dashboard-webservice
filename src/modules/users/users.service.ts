import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { hashString } from '../../common/utils/hash';
import { clampInt, buildMeta } from '../../common/utils/pagination';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { ListUsersQuery } from './dto/list-users.query';
import * as crypto from 'crypto';
import { MailService } from '../mail/mail.service';

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async list(q: ListUsersQuery) {
    const page = clampInt(q.page, 1, 1, 10_000);
    const limit = clampInt(q.limit, 20, 1, 100);
    const sort = q.sort ?? 'createdAt';
    const order = q.order ?? 'desc';

    const where: any = {};

    if (q.status) where.status = q.status;

    if (q.search?.trim()) {
      const s = q.search.trim();
      where.OR = [
        { email: { contains: s, mode: 'insensitive' } },
        { name: { contains: s, mode: 'insensitive' } },
      ];
    }

    if (q.role) {
      // Filter users by role name
      where.roles = { some: { role: { name: q.role } } };
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { [sort]: order },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          lastLoginAt: true,
          roles: { include: { role: true } },
        },
      }),
    ]);

    const mapped = data.map((u) => ({
      ...u,
      roles: u.roles.map((r) => r.role.name),
    }));

    return { data: mapped, meta: buildMeta(page, limit, total) };
  }

  async get(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        lastLoginAt: true,
        roles: { include: { role: true } },
      },
    });

    if (!user) throw new NotFoundException('User not found');

    return {
      ...user,
      roles: user.roles.map((r) => r.role.name),
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async create(dto: CreateUserDto, actorUserId: string) {
    const email = normalizeEmail(dto.email);
    const name = dto.name.trim();

    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new BadRequestException('Email already exists');

    // For portfolio: allow initial password. For enterprise: use password reset flow.
    const initialPassword = dto.initialPassword ?? 'ChangeMe123!';
    const passwordHash = await hashString(initialPassword);

    const user = await this.prisma.user.create({
      data: {
        email,
        name,
        passwordHash,
        status: 'ACTIVE',
      },
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        createdAt: true,
      },
    });

    // Assign roles: default VIEWER
    const roleNames: Array<'ADMIN' | 'STAFF' | 'VIEWER'> = dto.roles?.length
      ? dto.roles
      : ['VIEWER'];
    await this.replaceRoles(user.id, roleNames);

    // Return safe shape
    const fresh = await this.get(user.id);
    return {
      ...fresh,
      // In real enterprise: do not return initial password. Here, you can omit it.
      // initialPassword,
    };
  }

  async update(id: string, dto: UpdateUserDto) {
    const current = await this.prisma.user.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('User not found');

    const data: any = {};

    if (dto.name !== undefined) data.name = dto.name.trim();

    if (dto.email !== undefined) {
      const email = normalizeEmail(dto.email);
      const exists = await this.prisma.user.findUnique({ where: { email } });
      if (exists && exists.id !== id)
        throw new BadRequestException('Email already exists');
      data.email = email;
    }

    await this.prisma.user.update({ where: { id }, data });
    return this.get(id);
  }

  async setStatus(
    targetUserId: string,
    status: 'ACTIVE' | 'DISABLED',
    actorUserId: string,
  ) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!target) throw new NotFoundException('User not found');

    // Rule 1: no self-lockout
    if (targetUserId === actorUserId && status === 'DISABLED') {
      throw new ForbiddenException('You cannot disable your own account');
    }

    // Rule 2: must keep at least one ACTIVE admin
    // If disabling an active admin, ensure there will remain another active admin.
    if (target.status === 'ACTIVE' && status === 'DISABLED') {
      const isTargetAdmin = await this.isUserAdmin(targetUserId);
      if (isTargetAdmin) {
        const activeAdmins = await this.countActiveAdmins();
        if (activeAdmins <= 1) {
          throw new ForbiddenException('Cannot disable the last active ADMIN');
        }
      }
    }

    await this.prisma.user.update({
      where: { id: targetUserId },
      data: { status },
    });

    return this.get(targetUserId);
  }

  async setRoles(
    targetUserId: string,
    roles: Array<'ADMIN' | 'STAFF' | 'VIEWER'>,
    actorUserId: string,
  ) {
    const target = await this.prisma.user.findUnique({
      where: { id: targetUserId },
    });
    if (!target) throw new NotFoundException('User not found');

    if (!roles.length) throw new BadRequestException('roles cannot be empty');

    // Rule: must keep at least one ACTIVE admin
    const targetIsAdminNow = await this.isUserAdmin(targetUserId);
    const willBeAdmin = roles.includes('ADMIN');

    if (target.status === 'ACTIVE' && targetIsAdminNow && !willBeAdmin) {
      const activeAdmins = await this.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new ForbiddenException(
          'Cannot remove ADMIN from the last active ADMIN',
        );
      }
    }

    // Optional: prevent removing your own ADMIN if you are the last admin (covered above)
    // Optional: self-demotion guard (some systems prevent) — keep for enterprise strictness:
    if (targetUserId === actorUserId && targetIsAdminNow && !willBeAdmin) {
      const activeAdmins = await this.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new ForbiddenException(
          'You cannot remove your own ADMIN role as the last active ADMIN',
        );
      }
    }

    await this.replaceRoles(targetUserId, roles);
    return this.get(targetUserId);
  }

  // Admin-triggered password reset request:
  // Store hash(token), return token ONLY in non-production for demo.
  async requestPasswordReset(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = await hashString(rawToken);

    const expiresMinutes = 30;
    const expiresAt = new Date(Date.now() + expiresMinutes * 60 * 1000);

    await this.prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
      },
    });

    await this.mailService.send({
      to: user.email,
      subject: 'Password Reset Request',
      text: `You requested a password reset. Use the following token to reset your password. This token expires in ${expiresMinutes} minutes.\n\nToken: ${rawToken}`,
    });

    // Enterprise: send email. Portfolio: return token only in dev.
    if (process.env.NODE_ENV !== 'production') {
      return { success: true, resetToken: rawToken, expiresAt, id: userId };
    }

    return { success: true };
  }

  // --- helpers ---

  private async replaceRoles(
    userId: string,
    roleNames: Array<'ADMIN' | 'STAFF' | 'VIEWER'>,
  ) {
    // Ensure roles exist
    const roles = await this.prisma.role.findMany({
      where: { name: { in: roleNames as any } },
    });

    if (roles.length !== roleNames.length) {
      throw new BadRequestException('One or more roles do not exist');
    }

    // Replace set: delete then create
    await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId } });
      await tx.userRole.createMany({
        data: roles.map((r) => ({ userId, roleId: r.id })),
      });
    });
  }

  private async isUserAdmin(userId: string) {
    const row = await this.prisma.userRole.findFirst({
      where: { userId, role: { name: 'ADMIN' } },
      select: { userId: true },
    });
    return !!row;
  }

  private async countActiveAdmins() {
    return this.prisma.user.count({
      where: {
        status: 'ACTIVE',
        roles: { some: { role: { name: 'ADMIN' } } },
      },
    });
  }
}
