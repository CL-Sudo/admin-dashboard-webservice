import { IsString, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @IsString()
  @MinLength(20)
  resetToken!: string;

  @IsString()
  @MinLength(8)
  newPassword!: string;
}
