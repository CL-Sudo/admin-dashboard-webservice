import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { clampInt, buildMeta } from '../../common/utils/pagination';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: any) {
    const page = clampInt(q.page, 1, 1, 10_000);
    const limit = clampInt(q.limit, 20, 1, 100);

    const where: any = {};
    if (q.actorUserId) where.actorUserId = q.actorUserId;
    if (q.action) where.action = q.action;

    const [total, data] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { actor: { select: { id: true, email: true, name: true } } },
      }),
    ]);

    return { data, meta: buildMeta(page, limit, total) };
  }
}
