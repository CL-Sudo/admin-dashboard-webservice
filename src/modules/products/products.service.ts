import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { clampInt, buildMeta } from '../../common/utils/pagination';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { SUPABASE } from 'src/integrations/supabase/supabase.provider';
import { CreateProductImageUploadDto } from './dto/create-product-image-upload.dto';
import { ConfigService } from '@nestjs/config';
import { CommitProductImageDto } from './dto/commit-product-image.dto';
import { RemoveProductImageDto } from './dto/remove-product-image.dto';

type ListQuery = {
  search?: string;
  status?: 'ACTIVE' | 'DRAFT' | 'ARCHIVED';
  categoryId?: string;
  page?: any;
  limit?: any;
  sort?: 'createdAt' | 'priceCents' | 'name';
  order?: 'asc' | 'desc';
};

function extFromFilename(name: string) {
  const i = name.lastIndexOf('.');
  return i >= 0 ? name.slice(i + 1).toLowerCase() : '';
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(SUPABASE) private readonly supabase: any,
  ) {}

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

  async createImageUploadUrl(dto: CreateProductImageUploadDto) {
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
    });
    if (!product) throw new NotFoundException('Product not found');

    // basic validations (do more if you want)
    const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
    if (!allowed.has(dto.contentType))
      throw new BadRequestException('Unsupported image type');

    const ext = extFromFilename(dto.filename);
    if (!ext)
      throw new BadRequestException('Filename must include an extension');

    const bucket = this.config.getOrThrow<string>('SUPABASE_STORAGE_BUCKET', {
      infer: true,
    });
    const upsert = dto.upsert === 'true';
    const path = `products/${dto.productId}/${crypto.randomUUID()}.${ext}`;

    // Create signed upload URL (valid ~2 hours). :contentReference[oaicite:1]{index=1}
    const { data, error } = await this.supabase.storage
      .from(bucket)
      .createSignedUploadUrl(path, { upsert });

    if (error) throw new BadRequestException(error.message);

    // If bucket is public you can compute a public URL (or use getPublicUrl). :contentReference[oaicite:2]{index=2}
    const isPublic =
      this.config.getOrThrow<string>('SUPABASE_BUCKET_PUBLIC', {
        infer: true,
      }) === 'true';
    const publicUrl = isPublic
      ? `${this.config.getOrThrow<string>('SUPABASE_URL', { infer: true })}/storage/v1/object/public/${bucket}/${path}`
      : null;

    return {
      bucket,
      path,
      token: data.token,
      signedUrl: data.signedUrl,
      publicUrl,
    };
  }

  async commitImage(productId: string, dto: CommitProductImageDto) {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET!;
    const isPublic = process.env.SUPABASE_BUCKET_PUBLIC === 'true';

    if (!isPublic) {
      // You said public, so keep it strict. If you later switch private, we’ll revise.
      throw new BadRequestException(
        'Bucket must be public for imageUrl commit',
      );
    }

    // 1) read current imagePath
    const current = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, imagePath: true },
    });
    if (!current) throw new NotFoundException('Product not found');

    const oldPath = current.imagePath;

    // 2) update DB first (so product shows new image even if cleanup fails)
    const updated = await this.prisma.product.update({
      where: { id: productId },
      data: {
        imagePath: dto.imagePath,
        imageUrl: dto.imageUrl,
      },
      select: {
        id: true,
        name: true,
        sku: true,
        imagePath: true,
        imageUrl: true,
        updatedAt: true,
      },
    });

    // 3) delete old file if it exists and differs
    if (oldPath && oldPath !== dto.imagePath) {
      const { error } = await this.supabase.storage
        .from(bucket)
        .remove([oldPath]);
      // Don’t fail the request if cleanup fails; log and continue.
      if (error) {
        console.warn('[supabase.remove] failed', {
          productId,
          oldPath,
          error: error.message,
        });
      }
    }

    return updated;
  }

  async removeImage(productId: string, dto: RemoveProductImageDto) {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET!;

    const current = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, imagePath: true },
    });
    if (!current) throw new NotFoundException('Product not found');

    if (!current.imagePath) {
      // already removed
      return { success: true };
    }

    // optional safety check
    if (dto.expectedImagePath && dto.expectedImagePath !== current.imagePath) {
      throw new BadRequestException('Image path mismatch');
    }

    const pathToDelete = current.imagePath;

    // Clear DB first
    await this.prisma.product.update({
      where: { id: productId },
      data: { imagePath: null, imageUrl: null },
    });

    // Delete storage object
    const { error } = await this.supabase.storage
      .from(bucket)
      .remove([pathToDelete]);
    if (error) {
      console.warn('[supabase.remove] failed', {
        productId,
        pathToDelete,
        error: error.message,
      });
    }

    return { success: true };
  }
}
