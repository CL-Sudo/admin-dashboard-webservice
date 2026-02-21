import { IsIn, IsOptional, IsString } from 'class-validator';

export class ListAuditQuery {
  @IsOptional()
  @IsString()
  action?: string;

  @IsOptional()
  @IsString()
  entityType?: string; // e.g. "User", "Product"

  @IsOptional()
  @IsString()
  entityId?: string;

  @IsOptional()
  @IsString()
  actorUserId?: string;

  // ISO date strings accepted (you can make this stricter if you want)
  @IsOptional()
  @IsString()
  createdFrom?: string;

  @IsOptional()
  @IsString()
  createdTo?: string;

  @IsOptional()
  // @IsInt()
  // @Min(1)
  page?: number;

  @IsOptional()
  // @IsInt()
  // @Min(1)
  // @Max(200)
  limit?: number;

  @IsOptional()
  @IsIn(['createdAt'])
  sort?: 'createdAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}
