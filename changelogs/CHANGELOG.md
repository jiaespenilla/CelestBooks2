# CelestPulse Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [PHASE-0] - 2026-08-18

### Added

#### Database & Prisma (packages/prisma)
- **Multi-tenant Prisma Schema** (`schema.prisma`): Complete schema with 10 core models:
  - `Organization` - Multi-tenant organizations with settings (JSON), branding, subscription info
  - `User` - Users with MFA support (TOTP), status tracking, avatar, last login
  - `Role` - Flexible RBAC roles with `PermissionScope` (GLOBAL, ORGANIZATION, DEPARTMENT, SELF), system role protection
  - `Permission` - 30+ granular permissions across resources (users, roles, organizations, departments, employees, attendance, leave, payroll, reports, settings, audit)
  - `Department` - Hierarchical departments with manager assignment
  - `Employee` - Employee profiles linked to users, with employment details
  - `AuditLog` - Immutable audit trail with old/new values, IP, user-agent, request ID, severity
  - `SystemSetting` - Platform-wide configuration
  - `OrganizationSetting` - Per-organization configuration
  - `RefreshToken` - Token rotation with device tracking, revocation, expiry
- **RLS Migration** (`migrations/001_phase0_foundation/migration.sql`):
  - Row-Level Security enabled on all tenant-scoped tables
  - Policies using GUC `current_setting('app.tenant_id')` for tenant isolation
  - Works with connection pooling (PgBouncer) via Prisma middleware
  - Seed data: 30+ permissions, 6 system roles (Super Admin, Org Admin, HR Manager, Department Head, Employee, Payroll Officer)
- **Seed Script** (`seed.ts`):
  - Demo organization with Philippine defaults (timezone Asia/Manila, PHP currency)
  - Super admin user with bcrypt password hashing
  - Complete role-permission matrix
  - System and organization settings

#### Prisma Client Wrapper (packages/prisma/src/index.ts)
- **TenantAwarePrismaClient**: Extends PrismaClient with:
  - `$setTenantContext(tenantId)` - Sets GUC for current transaction
  - `$withTenantContext(tenantId, callback)` - Scoped tenant context
  - `$executeTransactionWithTenant(tenantId, callback)` - Transaction with guaranteed tenant context
  - Middleware validates tenant context on all queries (throws if missing)
  - Transaction propagation ensures tenant context persists across queries

#### Backend - Core Infrastructure (apps/backend)
- **Bootstrap** (`main.ts`):
  - NestJS with Swagger/OpenAPI at `/api/docs`
  - Helmet, CORS, Global ValidationPipe (whitelist, transform, forbidNonWhitelisted)
  - Global exception filter and transform interceptor
  - Request ID tracking via `x-request-id` header
- **App Module** (`app.module.ts`):
  - ConfigModule with validation (JWT, database, app, MFA, rate limit, CORS)
  - ThrottlerModule for rate limiting
  - Feature modules: Auth, Organizations, Users, Roles, Audit, Health
- **Prisma Service** (`common/services/prisma.service.ts`):
  - Extends TenantAwarePrismaClient
  - Health checks (`$queryRaw` SELECT 1)
  - Graceful shutdown handling

#### Backend - Authentication Module (apps/backend/src/modules/auth)
- **AuthService**: Register, login, logout, token refresh, MFA setup/verify/disable, password change, organization switching
- **JWT Strategy**: Access tokens (15min), Refresh tokens (7d) with rotation
- **MFA Service** (speakeasy): TOTP secret generation, QR code (qrcode), backup codes (10), verification with window
- **TenantContextService**: Sets organization context via GUC
- **DTOs**: RegisterDto, LoginDto, MfaSetupDto, MfaVerifyDto, ChangePasswordDto, SwitchOrgDto with full validation

#### Backend - Organizations Module (apps/backend/src/modules/organizations)
- **OrganizationService**: Get/update profile, get/update settings, branding, subscription info
- **Audit logging** on all mutations

#### Backend - Users Module (apps/backend/src/modules/users)
- **UsersService**: CRUD within organization, status management, role assignment, permission retrieval
- **Audit logging** on create/update/delete/status-change/role-assignment

#### Backend - Roles Module (apps/backend/src/modules/roles)
- **RolesService**: Custom role CRUD, system role protection (non-deletable), permission assignment/revocation
- **System roles**: Pre-seeded, protected from deletion

#### Backend - Audit Module (apps/backend/src/modules/audit)
- **AuditService**: `logFromRequest()`, entity trails, dashboard stats, export
- **AuditController**: Filter by entity, action, user, date range, severity; pagination

#### Backend - Health Module (apps/backend/src/modules/health)
- **HealthController**: `/health` (liveness), `/health/ready` (readiness with DB check)

#### Backend - Common Infrastructure
- **Guards**: `JwtAuthGuard`, `RolesGuard` (permission enforcement via `@RequirePermissions()`)
- **Decorators**: `@CurrentUser`, `@CurrentOrg`, `@CurrentRole`, `@RequirePermissions`, `@RequestId`
- **Filters**: `AllExceptionsFilter` - Standardized error responses, Prisma error code handling
- **Interceptors**: `TransformInterceptor` - Standardized success response wrapper
- **Environment Template** (`.env.example`): Complete configuration reference

#### Frontend - Core Setup (apps/frontend)
- **Next.js 14** with App Router, TypeScript strict mode
- **Tailwind CSS** with CSS variables for theming (light/dark via `next-themes`)
- **Package.json**: Dependencies for TanStack Query, React Hook Form, Zod, Axios, Sonner, Lucide React, date-fns, clsx, tailwind-merge
- **Configuration**: `next.config.js`, `tsconfig.json`, `tailwind.config.js`, `postcss.config.js`
- **Global Styles** (`src/styles/globals.css`): CSS variable-based design system
- **Utilities** (`src/lib/utils.ts`): `cn()`, formatters (date, currency PHP), `getInitials`, `generateRequestId`, `debounce`, `sleep`
- **API Client** (`src/lib/api.ts`): Axios instance with:
  - Auth interceptors (Bearer token, auto-refresh on 401)
  - Organization context header (`X-Organization-Id`)
  - Request ID tracking (`X-Request-Id`)
  - Response timing logs (dev)
  - Token persistence (localStorage)
  - Auth methods: register, login, logout, getMe, switchOrganization, getUserOrganizations
- **Providers** (`src/app/providers.tsx`): QueryClient, ThemeProvider, Toaster, ReactQueryDevtools
- **Root Layout** (`src/app/layout.tsx`): Metadata, font, providers

### Security
- **Multi-layer tenant isolation**:
  - Application layer: Prisma middleware validates `X-Organization-Id` header
  - Database layer: PostgreSQL RLS policies enforce tenant isolation
- **Authentication**: JWT with short-lived access tokens, rotating refresh tokens, device tracking
- **MFA**: TOTP (RFC 6238) with backup codes, QR code setup
- **Passwords**: bcrypt with 12 rounds
- **Rate limiting**: ThrottlerModule (configurable)
- **Headers**: Helmet for security headers, CORS with explicit origin
- **Audit trail**: Immutable logs for all sensitive operations with context capture

### Philippine Compliance
- Default timezone: `Asia/Manila`
- Default currency: `PHP` (Philippine Peso)
- Date formatting: `en-PH` locale
- Statutory rules framework: effective-dated, versioned (placeholder in settings)

### Developer Experience
- **OpenAPI/Swagger**: `/api/docs` with Bearer auth + `X-Organization-Id` header
- **Standardized responses**: Success wrapper + error format across all endpoints
- **Request tracing**: `X-Request-Id` propagated through logs and audit
- **Type safety**: End-to-end TypeScript, Zod validation on backend, shared types
- **Hot reload**: NestJS + Next.js dev servers

---

## Commit Convention

This project follows the **[PHASE-X]** commit convention for major milestones:

```
[PHASE-0] Foundation: Multi-tenant auth, RBAC, audit, Prisma RLS
[PHASE-1] Employee & Org Structure: Departments, employees, hierarchy
[PHASE-2] Time & Attendance: Shifts, clock-in/out, schedules, overtime
[PHASE-3] Leave Management: Leave types, requests, balances, approvals
[PHASE-4] Payroll Engine: Philippine compliance, 13th month, statutory deductions
[PHASE-5] Reports & Analytics: Dashboards, exports, scheduled reports
[PHASE-6] Frontend Polish: Complete UI, mobile, accessibility, i18n
```

Each phase commit includes:
- Database migrations
- Backend modules with tests
- Frontend features
- Updated documentation
- CHANGELOG entry

---

## Version History

| Version | Date | Phase | Description |
|---------|------|-------|-------------|
| 0.1.0 | 2026-08-18 | PHASE-0 | Foundation: Multi-tenant auth, RBAC, audit, Prisma RLS |

---

## Upcoming (Phase 1)

- Department management UI
- Employee profiles and hierarchy
- Organization chart visualization
- Bulk employee import (CSV)
- Employment type configuration (regular, probationary, contractual)