import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma/prisma.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const prisma = app.get(PrismaService);
  prisma.enableShutdownHooks(app);

  const config = app.get(ConfigService);
  const port = config.get<number>('app.port', { infer: true }) ?? 3000;

  await app.listen(port);
}
bootstrap();
