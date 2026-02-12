import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { JwtGuard } from '../../common/guards/jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { Audit } from '../../common/decorators/audit.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';

@Controller('categories')
@UseGuards(JwtGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @Roles('ADMIN', 'STAFF', 'VIEWER')
  list() {
    return this.categories.list();
  }

  @Post()
  @Roles('ADMIN', 'STAFF')
  @Audit({ action: 'CATEGORY_CREATE', entityType: 'Category' })
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  @Patch(':id')
  @Roles('ADMIN', 'STAFF')
  @Audit({ action: 'CATEGORY_UPDATE', entityType: 'Category' })
  update(@Param('id') id: string, @Body() dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @Audit({ action: 'CATEGORY_DELETE', entityType: 'Category' })
  remove(@Param('id') id: string) {
    return this.categories.remove(id);
  }
}
