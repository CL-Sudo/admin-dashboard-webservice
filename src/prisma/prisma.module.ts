import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// @Global(): so you don’t re-import it everywhere.
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
