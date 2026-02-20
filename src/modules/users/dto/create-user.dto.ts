import {
  ArrayMaxSize,
  IsArray,
  IsEmail,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(2)
  name!: string;

  // Optional: set initial password (for demo). In enterprise, prefer password reset flow.
  @IsOptional()
  @IsString()
  @MinLength(6)
  initialPassword?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(3)
  roles?: Array<'ADMIN' | 'STAFF' | 'VIEWER'>;
}
