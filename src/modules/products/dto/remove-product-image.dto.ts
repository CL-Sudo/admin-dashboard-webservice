import { IsOptional, IsString } from 'class-validator';

export class RemoveProductImageDto {
  // optional safety: require client to send the current path to prevent deleting unexpected file
  @IsOptional()
  @IsString()
  expectedImagePath?: string;
}
