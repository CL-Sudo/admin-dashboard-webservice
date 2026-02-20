import { ArrayMaxSize, IsArray, IsIn } from 'class-validator';

export class UpdateUserRolesDto {
  @IsArray()
  @ArrayMaxSize(3)
  @IsIn(['ADMIN', 'STAFF', 'VIEWER'], { each: true })
  roles!: Array<'ADMIN' | 'STAFF' | 'VIEWER'>;
}
