import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

function clampDays(days: number) {
  if (!Number.isFinite(days) || days < 1) return 30;
  if (days > 365) return 365;
  return Math.floor(days);
}

function normalizeGroupCount(count: unknown, field: string): number {
  if (typeof count === 'number') return count;
  if (!count || typeof count !== 'object') return 0;

  const record = count as Record<string, number | undefined>;
  return record[field] ?? record._all ?? 0;
}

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

  // ---------------------------
  // KPIs
  // ---------------------------
  async kpis() {
    const now = new Date();
    const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const d30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // Products (exclude soft deleted)
    const [
      totalProducts,
      productsMissingImage,
      productsNoCategory,
      productStatusCounts,
    ] = await this.prisma.$transaction([
      this.prisma.product.count({ where: { deletedAt: null } }),
      this.prisma.product.count({ where: { deletedAt: null, imageUrl: null } }),
      this.prisma.product.count({
        where: { deletedAt: null, categoryId: null },
      }),
      this.prisma.product.groupBy({
        by: ['status'],
        where: { deletedAt: null },
        _count: { id: true },
        orderBy: { status: 'desc' },
      }),
    ]);

    // Users
    const [
      totalUsers,
      activeUsers,
      disabledUsers,
      usersLoggedIn7d,
      usersDormant30d,
    ] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      this.prisma.user.count({ where: { status: 'DISABLED' } }),
      this.prisma.user.count({ where: { lastLoginAt: { gte: d7 } } }),
      this.prisma.user.count({
        where: {
          OR: [{ lastLoginAt: null }, { lastLoginAt: { lt: d30 } }],
        },
      }),
    ]);

    // Roles distribution (robust way using join table)
    // Adjust table/model names if yours differ (commonly UserRole)
    const roleRows = await this.prisma.userRole.groupBy({
      by: ['roleId'],
      _count: { roleId: true },
    });
    const roles = await this.prisma.role.findMany({
      where: { id: { in: roleRows.map((r) => r.roleId) } },
      select: { id: true, name: true },
    });
    const roleMap = new Map(roles.map((r) => [r.id, r.name]));
    const roleCounts = roleRows
      .map((r) => ({
        role: roleMap.get(r.roleId) ?? r.roleId,
        count: normalizeGroupCount(r._count, 'roleId'),
      }))
      .sort((a, b) => b.count - a.count);

    // Auth/Security KPIs
    const [activeRefreshSessions, pendingResetTokens, resetTokensExpiring24h] =
      await this.prisma.$transaction([
        this.prisma.refreshToken.count({
          where: {
            revokedAt: null,
            expiresAt: { gt: now },
          },
        }),
        this.prisma.passwordResetToken.count({
          where: { usedAt: null, expiresAt: { gt: now } },
        }),
        this.prisma.passwordResetToken.count({
          where: {
            usedAt: null,
            expiresAt: {
              gt: now,
              lt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
            },
          },
        }),
      ]);

    const productStatus = Object.fromEntries(
      productStatusCounts.map((r) => [
        r.status,
        normalizeGroupCount(r._count, 'id'),
      ]),
    );

    return {
      products: {
        total: totalProducts,
        missingImage: productsMissingImage,
        noCategory: productsNoCategory,
        status: productStatus, // { ACTIVE: n, DRAFT: n, ARCHIVED: n }
      },
      users: {
        total: totalUsers,
        active: activeUsers,
        disabled: disabledUsers,
        loggedIn7d: usersLoggedIn7d,
        dormant30d: usersDormant30d,
        roles: roleCounts, // [{ role: "ADMIN", count: 3 }, ...]
      },
      security: {
        activeRefreshSessions,
        pendingResetTokens,
        resetTokensExpiring24h,
      },
    };
  }

  // ---------------------------
  // Audit Trend (daily count)
  // Prisma can't groupBy "date_trunc(day, createdAt)" directly -> use raw SQL (Postgres)
  // ---------------------------
  async auditTrend(days: number) {
    const d = clampDays(days);
    const from = new Date(Date.now() - d * 24 * 60 * 60 * 1000);

    // Postgres date_trunc aggregation
    const rows = await this.prisma.$queryRaw<
      Array<{ day: string; count: number }>
    >`
      SELECT
        to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day,
        COUNT(*)::int AS count
      FROM "AuditLog"
      WHERE "createdAt" >= ${from}
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    return { from, days: d, data: rows };
  }

  // ---------------------------
  // Audit Breakdown (counts by action)
  // Great for stacked bar / legend
  // ---------------------------
  async auditBreakdown(days: number) {
    const d = clampDays(days);
    const from = new Date(Date.now() - d * 24 * 60 * 60 * 1000);

    const rows = await this.prisma.auditLog.groupBy({
      by: ['action'],
      where: { createdAt: { gte: from } },
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
    });

    return {
      from,
      days: d,
      data: rows.map((r) => ({
        action: r.action,
        count: normalizeGroupCount(r._count, 'id'),
      })),
    };
  }

  // ---------------------------
  // Product Status (donut)
  // ---------------------------
  async productStatus() {
    const rows = await this.prisma.product.groupBy({
      by: ['status'],
      where: { deletedAt: null },
      _count: { id: true },
    });

    return rows.map((r) => ({
      status: r.status,
      count: normalizeGroupCount(r._count, 'id'),
    }));
  }

  // ---------------------------
  // Category Coverage
  // - products per category
  // - categories with 0 products
  // ---------------------------
  async categoryCoverage() {
    // This assumes Category has relation field "products"
    // If yours differs, change _count.select accordingly.
    const categories = await this.prisma.category.findMany({
      select: {
        id: true,
        name: true,
        _count: {
          select: {
            products: {
              where: { deletedAt: null },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const coverage = categories.map((c) => ({
      categoryId: c.id,
      name: c.name,
      productCount: (c as any)._count.products as number,
    }));

    const zeroCategories = coverage.filter((c) => c.productCount === 0);

    // Top categories (useful for bar chart)
    const top = [...coverage]
      .sort((a, b) => b.productCount - a.productCount)
      .slice(0, 10);

    return { top, all: coverage, zeroCategories };
  }

  // ---------------------------
  // Needs Attention (actionable tables)
  // ---------------------------
  async needsAttention() {
    const now = new Date();
    const d7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [missingImages, noCategory, recentlyDisabledUsers, pendingResets] =
      await this.prisma.$transaction([
        this.prisma.product.findMany({
          where: { deletedAt: null, imageUrl: null },
          orderBy: { updatedAt: 'desc' },
          take: 10,
          select: {
            id: true,
            name: true,
            sku: true,
            status: true,
            updatedAt: true,
          },
        }),
        this.prisma.product.findMany({
          where: { deletedAt: null, categoryId: null },
          orderBy: { updatedAt: 'desc' },
          take: 10,
          select: {
            id: true,
            name: true,
            sku: true,
            status: true,
            updatedAt: true,
          },
        }),
        this.prisma.user.findMany({
          where: { status: 'DISABLED', updatedAt: { gte: d7 } },
          orderBy: { updatedAt: 'desc' },
          take: 10,
          select: { id: true, email: true, name: true, updatedAt: true },
        }),
        this.prisma.passwordResetToken.findMany({
          where: { usedAt: null, expiresAt: { gt: now } },
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            userId: true,
            createdAt: true,
            expiresAt: true,
            user: { select: { email: true, name: true } },
          },
        }),
      ]);

    return { missingImages, noCategory, recentlyDisabledUsers, pendingResets };
  }
}
