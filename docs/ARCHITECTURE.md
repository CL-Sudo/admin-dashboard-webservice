# Architecture Overview

This document summarizes the current backend architecture for the admin dashboard API.

## High-Level Diagram

```mermaid
flowchart LR
  Client[Admin Frontend / API Client] -->|HTTP /api/v1| Nest[NestJS API]
  Nest --> Auth[Auth + Guards]
  Nest --> Modules[Feature Modules]
  Modules --> Prisma[Prisma Service]
  Prisma --> Postgres[(PostgreSQL)]
  Modules --> Supabase[Supabase Storage]
  Modules --> Mail[Mail Service]
  Nest --> Logger[Winston Logger + HTTP Interceptor]

  Auth --> JWT[JWT Access/Refresh Tokens]
  Modules --> Audit[Audit Logging]
  Audit --> Prisma
```

## Main Components

- `AppModule`
  - Boots global config, middleware, and feature modules.
  - Adds request ID middleware for all routes.
- `AuthModule`
  - Handles login, refresh token rotation, logout, and password reset.
  - Uses JWT + hashed token storage in DB.
- `UsersModule`
  - Manages users, roles, status updates, and admin-triggered password reset requests.
  - Enforces guardrails like "cannot remove last active admin."
- `ProductsModule`
  - CRUD for products with soft-delete.
  - Image upload flow via Supabase signed upload URL + commit/remove endpoints.
- `CategoriesModule`
  - CRUD for product categories.
- `AuditModule`
  - Query audit events (who did what and when).
- `DashboardModule`
  - Aggregated reporting endpoints for metrics and trends.
- `MailModule`
  - Email delivery service (used for password reset flows).

## Request Lifecycle

1. Client sends request to `/api/v1/...`.
2. `RequestIdMiddleware` adds request ID for traceability.
3. Global `ValidationPipe` validates DTOs and strips unknown fields.
4. Guards check JWT and roles for protected routes.
5. Controller calls service method.
6. Service executes business logic and reads/writes via `PrismaService`.
7. `HttpLoggerInterceptor` logs request/response metadata.
8. Response is returned as JSON.

## Auth Flow (Access + Refresh)

1. `POST /auth/login` validates credentials.
2. Server returns access token + refresh token.
3. Refresh token hash is stored in `RefreshToken` table.
4. `POST /auth/refresh` verifies JWT signature and matches token hash from active token records.
5. Rotation happens: old refresh token is revoked, new pair is issued.
6. `POST /auth/logout` revokes active refresh tokens for current user.

## Data Model Summary

Core entities in `prisma/schema.prisma`:

- `User`, `Role`, `UserRole`
- `RefreshToken`, `PasswordResetToken`
- `Product`, `Category`
- `AuditLog`

Notable patterns:

- Soft delete for products (`deletedAt`).
- Audit-friendly indexes on `AuditLog`.
- Role many-to-many relation via `UserRole`.

## Configuration

Environment config is loaded through `ConfigModule` and validated at startup.

Required core values:

- `PORT`
- `DATABASE_URL`
- `JWT_ACCESS_SECRET`

Additional values used by features:

- `JWT_REFRESH_SECRET`, token TTL settings
- Mail settings (`MAIL_*`)
- Supabase settings (`SUPABASE_*`)

## Current Tradeoffs

- Refresh/reset token matching currently scans recent candidates and compares bcrypt hashes. This is acceptable for a portfolio project but should be optimized for large-scale production workloads.
- API documentation is route-list based in `README.md`; Swagger/OpenAPI generation is a logical next step.
