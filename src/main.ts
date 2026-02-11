import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma/prisma.service';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api/v1');

  // whitelist: true - strips unknown properties
  // transform: true - automatically transform payloads to DTO instances
  // forbidNonWhitelisted: true - throw error if non-whitelisted properties are present
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  // If deploy FE separately, set proper CORS origin(s)
  // origin: true - Accepts requests from any origin (any domain). In production, replace this with specific domains
  // credentials: true - Allow cookies and auth headers to be sent with cross-origin requests.
  app.enableCors({
    origin: true,
    credentials: true,
  });

  const prisma = app.get(PrismaService);
  prisma.enableShutdownHooks(app);

  const config = app.get(ConfigService);
  const port = config.get<number>('app.port', { infer: true }) ?? 3000;

  await app.listen(port);
}
bootstrap();
