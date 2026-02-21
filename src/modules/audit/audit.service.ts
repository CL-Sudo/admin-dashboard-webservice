import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { clampInt, buildMeta } from '../../common/utils/pagination';
import { ListAuditQuery } from './dto/list-audit.query';

function toDateOrThrow(s?: string) {
  if (!s) return undefined;
  const d = new Date(s);
  if (Number.isNaN(d.getTime()))
    throw new BadRequestException(`Invalid date: ${s}`);
  return d;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: ListAuditQuery) {
    const page = clampInt(q.page, 1, 1, 100000);
    const limit = clampInt(q.limit, 25, 1, 200);
    const sort = q.sort ?? 'createdAt';
    const order = q.order ?? 'desc';

    const createdFrom = toDateOrThrow(q.createdFrom);
    const createdTo = toDateOrThrow(q.createdTo);

    const where: any = {};

    if (q.action) where.action = q.action;
    if (q.entityType) where.entityType = q.entityType;
    if (q.entityId) where.entityId = q.entityId;
    if (q.actorUserId) where.actorUserId = q.actorUserId;

    if (createdFrom || createdTo) {
      where.createdAt = {};
      if (createdFrom) where.createdAt.gte = createdFrom;
      if (createdTo) where.createdAt.lte = createdTo;
    }

    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { [sort]: order },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          actor: { select: { id: true, email: true, name: true } }, // adjust to your user fields
        },
      }),
    ]);

    return { data: rows, meta: buildMeta(page, limit, total) };
  }
}
