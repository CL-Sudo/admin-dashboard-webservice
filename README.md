# Admin Dashboard Webservice

Backend API for an admin dashboard built with NestJS and Prisma.
It handles authentication, role-based access, user management, products, categories, audit logs, dashboard analytics, and email notifications.

## Tech Stack

- `NestJS` (TypeScript)
- `Prisma` + PostgreSQL
- `JWT` auth (access + refresh)
- `Supabase Storage` (product images)
- `Winston` logging
- `Jest` unit/e2e tests

## Features

- JWT login, refresh, logout, and password reset
- Role-based authorization (`ADMIN`, `STAFF`, `VIEWER`)
- User CRUD with role/status safeguards (prevent removing last active admin)
- Product CRUD with soft delete and image upload/commit/remove flow
- Category management
- Audit logs and dashboard metrics endpoints
- Request ID middleware and structured HTTP logging

## Quick Start

### 1) Install dependencies

```bash
yarn install
```

### 2) Configure environment

Copy `.env.example` to `.env` and update values:

```bash
NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/admin_dashboard
JWT_ACCESS_SECRET=replace-with-strong-secret
JWT_REFRESH_SECRET=replace-with-another-strong-secret
JWT_ACCESS_TTL_SECONDS=900
JWT_REFRESH_TTL_SECONDS=604800
MAIL_FROM=Admin Dashboard <no-reply@admin.local>
MAIL_HOST=localhost
MAIL_PORT=1025
MAIL_USER=
MAIL_PASS=
MAIL_SECURE=false
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=product-images
SUPABASE_BUCKET_PUBLIC=true
ADMIN_SEED_EMAIL=admin@example.com
ADMIN_SEED_PASSWORD=ChangeMe123!
```

### 3) Generate Prisma client and run migrations

```bash
npx prisma generate
npx prisma migrate deploy
```

For local development, you can use:

```bash
npx prisma migrate dev
```

### 4) Seed roles and admin user

```bash
yarn seed
```

### 5) Run the API

```bash
yarn start:dev
```

Base URL: `http://localhost:3000`
API prefix: `/api/v1`

## Scripts

- `yarn start` - start app
- `yarn start:dev` - start in watch mode
- `yarn build` - compile app
- `yarn start:prod` - run compiled app
- `yarn lint` - lint files
- `yarn test` - unit tests
- `yarn test:e2e` - e2e tests
- `yarn test:cov` - coverage
- `yarn seed` - seed roles/admin

## API Overview

All routes are prefixed with `/api/v1`.

- `POST /auth/login`
- `POST /auth/refresh`
- `POST /auth/logout`
- `POST /auth/reset-password`
- `GET /users`
- `GET /users/:id`
- `POST /users`
- `PATCH /users/:id`
- `PATCH /users/:id/status`
- `PATCH /users/:id/roles`
- `POST /users/:id/password-reset`
- `GET /products`
- `GET /products/:id`
- `POST /products`
- `PATCH /products/:id`
- `DELETE /products/:id`
- `POST /products/image-upload-url`
- `POST /products/:id/image/commit`
- `POST /products/:id/image/remove`
- `GET /categories`
- `POST /categories`
- `PATCH /categories/:id`
- `DELETE /categories/:id`
- `GET /audit`
- `GET /dashboard/metrics`
- `GET /dashboard/activity`
- `GET /dashboard/kpis`
- `GET /dashboard/audit-trend`
- `GET /dashboard/audit-breakdown`
- `GET /dashboard/product-status`
- `GET /dashboard/category-coverage`
- `GET /dashboard/needs-attention`
- `POST /mail/test`

## Project Structure

```text
src/
  common/        # decorators, guards, middleware, interceptors, utils
  config/        # env-driven app/auth/db/mail/supabase config
  integrations/  # third-party integrations (Supabase)
  logger/        # Winston logger setup
  modules/       # feature modules (auth, users, products, etc.)
  prisma/        # Prisma service/module
prisma/
  schema.prisma
  migrations/
  seed.ts
```

## Documentation

- Architecture: `docs/ARCHITECTURE.md`

## Tradeoffs and Future Improvements

- Current auth token lookup uses bcrypt compare over recent token candidates (portfolio-friendly). A production setup should add indexed lookup strategy.
- Add OpenAPI/Swagger docs and request/response examples.
- Expand integration tests for auth and image upload flows.

## Docker

### Development (hot reload)

1. Copy env and keep container-safe hosts:

```bash
cp .env.example .env
```

For Docker compose, database and mail host are injected automatically.

2. Start dev stack:

```bash
docker compose -f docker-compose.dev.yml up --build
# or
yarn dev:up
# or (run in background)
yarn dev:up:detached
```

The dev stack runs an `init` job once (`prisma generate`, migrations, seed), then starts the API in watch mode.

Services:

- API: `http://localhost:3000`
- Postgres: `localhost:5432`
- MailHog UI: `http://localhost:8025`

### Staging (local, production-like)

```bash
docker compose -f docker-compose.staging.yml up --build
# or
yarn staging:up
# or (run in background)
yarn staging:up:detached
```

This staging stack runs Postgres, applies Prisma migrations once, then starts the API.
It reads app variables from `.env.staging`.

### Render staging deployment

1. Push this repo and create a Blueprint service in Render using `render.yaml`.
2. Render provisions:
- Web service: `admin-dashboard-api-staging`
- Postgres database: `admin-dashboard-db-staging`
3. Configure the remaining environment variables in Render dashboard (JWT, mail, Supabase, optional seed credentials).
4. Deploy. Health check endpoint is:
- `GET /api/v1/health`

Container startup behavior:
- `RUN_MIGRATIONS=true` runs `prisma migrate deploy` before app boot.
- `RUN_SEED=true` runs `prisma db seed` once at startup.

### Useful commands

```bash
# stop and remove containers
docker compose -f docker-compose.dev.yml down
# or
yarn dev:down

# stop and remove containers + volumes (reset DB)
docker compose -f docker-compose.dev.yml down -v
# or
yarn dev:reset

# stop staging stack
docker compose -f docker-compose.staging.yml down
# or
yarn staging:down

# reset staging DB volume
docker compose -f docker-compose.staging.yml down -v
# or
yarn staging:reset

# run seed manually in staging stack
docker compose -f docker-compose.staging.yml run --rm migrate sh -c "yarn prisma db seed"
```
