import {
  Controller,
  Get,
  Param,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ProductsService } from './products.service';
import { JwtGuard } from '../../common/guards/jwt.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Audit } from '../../common/decorators/audit.decorator';
import { AuditInterceptor } from '../../common/interceptors/audit.interceptor';
import { CreateProductImageUploadDto } from './dto/create-product-image-upload.dto';
import { CommitProductImageDto } from './dto/commit-product-image.dto';
import { RemoveProductImageDto } from './dto/remove-product-image.dto';

@Controller('products')
@UseGuards(JwtGuard, RolesGuard)
@UseInterceptors(AuditInterceptor)
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @Roles('ADMIN', 'STAFF', 'VIEWER')
  list(@Query() q: any) {
    return this.products.list(q);
  }

  @Get(':id')
  @Roles('ADMIN', 'STAFF', 'VIEWER')
  get(@Param('id') id: string) {
    return this.products.get(id);
  }

  @Post()
  @Roles('ADMIN', 'STAFF')
  @Audit({ action: 'PRODUCT_CREATE', entityType: 'Product' })
  create(@Body() dto: CreateProductDto) {
    return this.products.create(dto);
  }

  @Patch(':id')
  @Roles('ADMIN', 'STAFF')
  @Audit({ action: 'PRODUCT_UPDATE', entityType: 'Product' })
  update(@Param('id') id: string, @Body() dto: UpdateProductDto) {
    return this.products.update(id, dto);
  }

  @Delete(':id')
  @Roles('ADMIN')
  @Audit({ action: 'PRODUCT_DELETE', entityType: 'Product' })
  remove(@Param('id') id: string) {
    return this.products.softDelete(id);
  }

  @Post('image-upload-url')
  @Roles('ADMIN', 'STAFF')
  createImageUploadUrl(@Body() dto: CreateProductImageUploadDto) {
    return this.products.createImageUploadUrl(dto);
  }

  @Post(':id/image/commit')
  @Roles('ADMIN', 'STAFF')
  commitImage(@Param('id') id: string, @Body() dto: CommitProductImageDto) {
    return this.products.commitImage(id, dto);
  }

  @Post(':id/image/remove')
  @Roles('ADMIN', 'STAFF')
  removeImage(@Param('id') id: string, @Body() dto: RemoveProductImageDto) {
    return this.products.removeImage(id, dto);
  }
}
