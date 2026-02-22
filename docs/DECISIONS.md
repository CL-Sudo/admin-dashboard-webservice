# Engineering Decisions

This file documents key implementation decisions in this project and why they were made.

## 1) NestJS Modular Structure

- Decision: Organize features into modules (`auth`, `users`, `products`, `categories`, `audit`, `dashboard`, `mail`).
- Why: Keeps boundaries clear, improves maintainability, and makes testing/service ownership easier.

## 2) Prisma + PostgreSQL for Persistence

- Decision: Use Prisma ORM with PostgreSQL.
- Why: Strong TypeScript integration, clean query API, and straightforward schema/migration workflow for a backend portfolio project.

## 3) JWT Access + Refresh Token Strategy

- Decision: Use short-lived access tokens and longer-lived refresh tokens with rotation.
- Why: Better security than long-lived single-token auth while still keeping user sessions convenient.

## 4) Store Token Hashes (Not Raw Tokens)

- Decision: Store hashed refresh/reset tokens in DB.
- Why: Reduces impact if database records are exposed; raw tokens are never persisted.

## 5) Role-Based Access Control (RBAC)

- Decision: Model roles as many-to-many (`User`, `Role`, `UserRole`) and enforce access via guards/decorators.
- Why: Flexible assignment model and clear authorization semantics for admin dashboard workflows.

## 6) Admin Safety Guardrails

- Decision: Prevent disabling/removing the last active `ADMIN` and prevent self-lockout edge cases.
- Why: Protects operational access and avoids accidental tenant lockout.

## 7) Soft Delete for Products

- Decision: Use `deletedAt` + status updates instead of hard delete.
- Why: Preserves historical data and supports audit/reporting use cases.

## 8) DTO Validation at API Boundary

- Decision: Use global Nest `ValidationPipe` with whitelist/transform/forbidNonWhitelisted.
- Why: Rejects malformed inputs early and keeps service logic focused on business rules.

## 9) Auditability and Request Traceability

- Decision: Add audit logging for sensitive actions and assign request IDs in middleware.
- Why: Improves debugging and accountability in admin operations.

## 10) Supabase Signed Upload URL for Images

- Decision: Use signed upload URL flow for product images, then commit image metadata in API.
- Why: Offloads file transfer from API server and keeps storage concerns separated from core CRUD logic.

## 11) Structured Logging with Winston

- Decision: Use Winston-based logger and HTTP interceptor.
- Why: Produces consistent logs and supports better diagnostics than plain console logging.

## 12) Portfolio-First Tradeoff on Token Lookup

- Decision: Compare bcrypt token hashes against recent candidate tokens during refresh/reset flows.
- Why: Simpler to explain in a portfolio context; noted as a production optimization target for high scale.
