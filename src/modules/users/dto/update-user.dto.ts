import { IsEmail, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  // Optional: allow email change (many systems lock this). If you allow it, keep unique + normalize.
  @IsOptional()
  @IsEmail()
  email?: string;
}
