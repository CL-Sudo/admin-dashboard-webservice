import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async metrics() {
    const [
      totalProducts,
      activeProducts,
      draftProducts,
      archivedProducts,
      totalCategories,
    ] = await Promise.all([
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.product.count({
        where: { deletedAt: null, status: 'ACTIVE' },
      }),
      this.prisma.product.count({
        where: { deletedAt: null, status: 'DRAFT' },
      }),
      this.prisma.product.count({
        where: { deletedAt: null, status: 'ARCHIVED' },
      }),
      this.prisma.category.count(),
    ]);

    const last7 = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const productsCreatedLast7Days = await this.prisma.product.count({
      where: { deletedAt: null, createdAt: { gte: last7 } },
    });

    return {
      totalProducts,
      activeProducts,
      draftProducts,
      archivedProducts,
      totalCategories,
      productsCreatedLast7Days,
    };
  }

  async activity(limit = 20) {
    return this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: { actor: { select: { id: true, email: true, name: true } } },
    });
  }
}
