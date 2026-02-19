import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { hashString } from '../../common/utils/hash';
import { clampInt, buildMeta } from '../../common/utils/pagination';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: any) {
    const page = clampInt(q.page, 1, 1, 10_000);
    const limit = clampInt(q.limit, 20, 1, 100);

    const where: any = {};
    if (q.status) where.status = q.status;
    if (q.search) {
      const s = String(q.search).trim();
      where.OR = [
        { email: { contains: s, mode: 'insensitive' } },
        { name: { contains: s, mode: 'insensitive' } },
      ];
    }

    const roleConditions: any[] = [
      {
        roles: {
          none: {
            role: {
              name: 'ADMIN',
            },
          },
        },
      },
    ];
    if (q.roleName) {
      roleConditions.push({
        roles: {
          some: {
            role: {
              name: q.roleName,
            },
          },
        },
      });
    }

    where.AND = roleConditions;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          createdAt: true,
          lastLoginAt: true,
          roles: { include: { role: true } },
        },
      }),
    ]);

    return { data, meta: buildMeta(page, limit, total) };
  }

  async create(dto: CreateUserDto) {
    const { email, name, password, roleName } = dto;
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new BadRequestException('Email is not available');

    const role = await this.prisma.role.findUnique({
      where: { name: roleName },
    });
    if (!role) throw new BadRequestException('Role not found');

    const passwordHash = await hashString(password);

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, name, passwordHash },
      });

      await tx.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: role.id } },
        update: {},
        create: { userId: user.id, roleId: role.id },
      });

      return tx.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          createdAt: true,
          lastLoginAt: true,
          roles: { include: { role: true } },
        },
      });
    });
  }

  async update(id: string, dto: UpdateUserDto) {
    const { email, name, password, roleName, status } = dto;

    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists && exists.id !== id)
      throw new BadRequestException('Email is not available');

    const current = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: { include: { role: true } } },
    });
    if (!current) throw new NotFoundException('User not found');

    let role: any = null;
    if (roleName) {
      role = await this.prisma.role.findUnique({
        where: { name: roleName },
      });
      if (!role) throw new BadRequestException('Role not found');
    }

    const data: any = {};
    if (email) data.email = email;
    if (name) data.name = name;
    if (status) data.status = status;
    if (password) data.passwordHash = await hashString(password);

    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data,
      });

      if (roleName && roleName !== current.roles[0]?.role.name) {
        await tx.userRole.deleteMany({ where: { userId: id } });

        await tx.userRole.create({
          data: { userId: id, roleId: role.id },
        });
      }

      return tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          status: true,
          createdAt: true,
          lastLoginAt: true,
          roles: { include: { role: true } },
        },
      });
    });
  }

  async setRole(userId: string, roleName: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const role = await this.prisma.role.findUnique({
      where: { name: roleName },
    });
    if (!role) throw new BadRequestException('Role not found');

    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      update: {},
      create: { userId, roleId: role.id },
    });

    return { success: true };
  }
}
