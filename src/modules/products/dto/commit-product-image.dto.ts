import { IsString, IsUrl } from 'class-validator';

export class CommitProductImageDto {
  @IsString()
  imagePath!: string;

  @IsUrl()
  imageUrl!: string;
}
