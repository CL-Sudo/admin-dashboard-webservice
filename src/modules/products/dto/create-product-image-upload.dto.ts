import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateProductImageUploadDto {
  @IsString()
  productId!: string;

  @IsString()
  filename!: string; // original name to infer extension

  @IsString()
  contentType!: string; // "image/png", "image/jpeg", etc.

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20_000_000)
  sizeBytes?: number;

  @IsOptional()
  @IsIn(['true', 'false'])
  upsert?: 'true' | 'false';
}
