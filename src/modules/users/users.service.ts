import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { hashString } from '../../common/utils/hash';
import { clampInt, buildMeta } from '../../common/utils/pagination';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: any) {
    const page = clampInt(q.page, 1, 1, 10_000);
    const limit = clampInt(q.limit, 20, 1, 100);

    const where: any = {};
    if (q.search) {
      const s = String(q.search).trim();
      where.OR = [
        { email: { contains: s, mode: 'insensitive' } },
        { name: { contains: s, mode: 'insensitive' } },
      ];
    }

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

  async create(email: string, name: string, password: string) {
    const exists = await this.prisma.user.findUnique({ where: { email } });
    if (exists) throw new BadRequestException('Email already exists');

    const passwordHash = await hashString(password);
    return this.prisma.user.create({ data: { email, name, passwordHash } });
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
