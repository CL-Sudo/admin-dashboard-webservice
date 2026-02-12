import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  list() {
    return this.prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  async create(dto: CreateCategoryDto) {
    const name = dto.name.trim();
    const exists = await this.prisma.category.findUnique({ where: { name } });
    if (exists) throw new BadRequestException('Category already exists');

    return this.prisma.category.create({ data: { name } });
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const current = await this.prisma.category.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Category not found');

    const name = dto.name?.trim();
    if (name) {
      const exists = await this.prisma.category.findUnique({ where: { name } });
      if (exists && exists.id !== id)
        throw new BadRequestException('Category already exists');
    }

    return this.prisma.category.update({ where: { id }, data: { name } });
  }

  async remove(id: string) {
    const current = await this.prisma.category.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Category not found');

    // If you want to block delete when products exist:
    const count = await this.prisma.product.count({
      where: { categoryId: id, deletedAt: null },
    });
    if (count > 0)
      throw new BadRequestException(
        'Cannot delete category with active products',
      );

    return this.prisma.category.delete({ where: { id } });
  }
}
