import { IsIn, IsOptional, IsString } from 'class-validator';

export class ListUsersQuery {
  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @IsOptional()
  @IsIn(['ADMIN', 'STAFF', 'VIEWER'])
  role?: 'ADMIN' | 'STAFF' | 'VIEWER';

  @IsOptional()
  // @IsInt()
  // @Min(1)
  page?: string;

  @IsOptional()
  // @IsInt()
  // @Min(1)
  // @Max(100)
  limit?: string;

  @IsOptional()
  @IsIn(['createdAt', 'email', 'name', 'lastLoginAt'])
  sort?: 'createdAt' | 'email' | 'name' | 'lastLoginAt';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';
}
