import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './config/env.validation';
import { PrismaService } from './prisma/prisma.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './modules/auth/auth.module';
import { ProductsModule } from './modules/products/products.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { AuditModule } from './modules/audit/audit.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { RolesModule } from './modules/roles/roles.module';
import { UsersModule } from './modules/users/users.module';

import appConfig from './config/app.config';
import authConfig from './config/auth.config';
import databaseConfig from './config/database.config';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { MailModule } from './modules/mail/mail.module';
import { mailConfig } from './config/mail.config';
import { SupabaseModule } from './integrations/supabase/supabase.module';
import { supabaseConfig } from './config/supabase.config';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // load in this order; later can override earlier
      envFilePath: [`.env.${process.env.NODE_ENV ?? 'development'}`, '.env'],
      // makes process.env reflect loaded .env (default true, but be explicit if you want)
      expandVariables: true,
      // Use .env for local only; in prod inject env vars from platform
      ignoreEnvFile: ['production', 'staging'].includes(
        process.env.NODE_ENV ?? '',
      ),
      // validate and transform env vars on startup
      validate: validateEnv,

      // make typed config available via registerAs() loaders
      load: [appConfig, authConfig, databaseConfig, mailConfig, supabaseConfig],
    }),
    PrismaModule,
    AuthModule,
    ProductsModule,
    CategoriesModule,
    AuditModule,
    DashboardModule,
    RolesModule,
    UsersModule,
    MailModule,
    SupabaseModule,
  ],
  controllers: [AppController],
  providers: [AppService, PrismaService],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('/{*path}');
  }
}
