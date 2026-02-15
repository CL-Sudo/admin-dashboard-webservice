import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from './prisma/prisma.service';
import { ValidationPipe } from '@nestjs/common';
import { createWinstonLogger } from './logger/winston.factory';
import { WinstonModule } from 'nest-winston';
import { HttpLoggerInterceptor } from './common/interceptors/http-logger.interceptor';

async function bootstrap() {
  // const winstonLogger = createWinstonLogger();
  const nestLogger = WinstonModule.createLogger({
    instance: createWinstonLogger(),
  });
  const app = await NestFactory.create(AppModule, {
    logger: nestLogger,
  });

  // If you're behind a proxy / load balancer:
  // app.set('trust proxy', 1);

  // const logger = app.get(WinstonModule);
  // const logger = app.get(WINSTON_MODULE_NEST_PROVIDER);
  // app.useLogger(logger);
  app.useGlobalInterceptors(new HttpLoggerInterceptor(nestLogger));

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
