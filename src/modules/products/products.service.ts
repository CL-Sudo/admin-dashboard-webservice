import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { clampInt, buildMeta } from '../../common/utils/pagination';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

type ListQuery = {
  search?: string;
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  categoryId?: string;
  page?: any;
  limit?: any;
  sort?: 'createdAt' | 'priceCents' | 'name';
  order?: 'asc' | 'desc';
};

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: ListQuery) {
    const page = clampInt(q.page, 1, 1, 10_000);
    const limit = clampInt(q.limit, 20, 1, 100);

    const sort = q.sort ?? 'createdAt';
    const order = q.order ?? 'desc';

    const where: any = {
      deletedAt: null,
    };

    if (q.status) where.status = q.status;
    if (q.categoryId) where.categoryId = q.categoryId;

    if (q.search && q.search.trim().length > 0) {
      const s = q.search.trim();
      where.OR = [
        { name: { contains: s, mode: 'insensitive' } },
        { sku: { contains: s, mode: 'insensitive' } },
      ];
    }

    const [total, data] = await this.prisma.$transaction([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        include: { category: true },
        orderBy: { [sort]: order },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return { data, meta: buildMeta(page, limit, total) };
  }

  async get(id: string) {
    const p = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
      include: { category: true },
    });
    if (!p) throw new NotFoundException('Product not found');
    return p;
  }

  async create(dto: CreateProductDto) {
    const sku = dto.sku.trim();
    if (!sku) throw new BadRequestException('SKU required');

    // Unique SKU check
    const exists = await this.prisma.product.findFirst({
      where: { sku, deletedAt: null },
    });
    if (exists && !exists.deletedAt)
      throw new BadRequestException('SKU already exists');

    return this.prisma.product.create({
      data: {
        name: dto.name.trim(),
        sku,
        description: dto.description?.trim(),
        priceCents: dto.priceCents,
        currency: dto.currency?.trim() ?? 'MYR',
        status: dto.status ?? 'ACTIVE',
        imageUrl: dto.imageUrl,
        categoryId: dto.categoryId,
      },
    });
  }

  async update(id: string, dto: UpdateProductDto) {
    const current = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
    });
    if (!current) throw new NotFoundException('Product not found');

    if (dto.sku) {
      const sku = dto.sku.trim();
      const other = await this.prisma.product.findFirst({
        where: { sku, deletedAt: null },
      });
      if (other && other.id !== id && !other.deletedAt) {
        throw new BadRequestException('SKU already exists');
      }
    }

    return this.prisma.product.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        sku: dto.sku?.trim(),
        description: dto.description?.trim(),
        priceCents: dto.priceCents,
        currency: dto.currency?.trim(),
        status: dto.status,
        imageUrl: dto.imageUrl,
        categoryId: dto.categoryId,
      },
    });
  }

  async softDelete(id: string) {
    const current = await this.prisma.product.findFirst({
      where: { id, deletedAt: null },
    });
    if (!current) throw new NotFoundException('Product not found');

    return this.prisma.product.update({
      where: { id },
      data: { deletedAt: new Date(), status: 'ARCHIVED' },
    });
  }
}
