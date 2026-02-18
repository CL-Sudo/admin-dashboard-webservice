import {
  IsString,
  MinLength,
  IsEmail,
  IsNotEmpty,
  IsEnum,
} from 'class-validator';
import { UserStatus } from '../../../../generated/prisma/client';

export class CreateUserDto {
  @IsString()
  @MinLength(2)
  @IsNotEmpty()
  name!: string;

  @IsEmail()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password!: string;

  @IsNotEmpty()
  @IsEnum(UserStatus)
  status!: UserStatus;

  @IsString()
  @IsNotEmpty()
  @IsEnum(['STAFF', 'VIEWER'] as const)
  roleName!: 'STAFF' | 'VIEWER';
}
