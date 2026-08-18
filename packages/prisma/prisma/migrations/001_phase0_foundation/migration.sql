-- ============================================================================
-- CelestPulse Phase 0: Platform Foundation Migration
-- Multi-tenant schema with Row-Level Security (RLS)
-- ============================================================================

-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- For fuzzy search (future)

-- ============================================================================
-- ENUMS
-- ============================================================================

CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING_VERIFICATION', 'SUSPENDED');
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED');
CREATE TYPE "RoleType" AS ENUM ('SYSTEM_ADMIN', 'ORG_ADMIN', 'PAYROLL_ADMIN', 'HR_MANAGER', 'MANAGER', 'SUPERVISOR', 'EMPLOYEE');
CREATE TYPE "PermissionScope" AS ENUM ('GLOBAL', 'ORGANIZATION', 'DEPARTMENT', 'SELF');

-- ============================================================================
-- TENANT CONTEXT GUC
-- ============================================================================

-- Each request sets this to the current organization_id
-- RLS policies read it via current_setting('app.tenant_id')
CREATE OR REPLACE FUNCTION set_tenant_context(tenant_id UUID)
RETURNS void AS $$
BEGIN
  PERFORM set_config('app.tenant_id', tenant_id::text, true);
END;
$$ LANGUAGE plpgsql;

-- Read current tenant context (safe - returns NULL if not set)
CREATE OR REPLACE FUNCTION current_tenant_id()
RETURNS UUID AS $$
BEGIN
  RETURN current_setting('app.tenant_id', true)::UUID;
EXCEPTION
  WHEN OTHERS THEN RETURN NULL;
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================================================
-- ORGANIZATIONS
-- ============================================================================

CREATE TABLE "organizations" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "name" VARCHAR(255) NOT NULL,
  "slug" VARCHAR(100) NOT NULL UNIQUE,
  "registrationNumber" VARCHAR(100),
  "taxIdNumber" VARCHAR(50),
  "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
  "primaryEmail" VARCHAR(255) NOT NULL,
  "primaryPhone" VARCHAR(50),
  "address" TEXT,
  "city" VARCHAR(100),
  "province" VARCHAR(100),
  "postalCode" VARCHAR(20),
  "country" VARCHAR(100) NOT NULL DEFAULT 'Philippines',
  "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Manila',
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "logoUrl" TEXT,
  "settings" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "deletedAt" TIMESTAMPTZ
);

CREATE INDEX "idx_organizations_status" ON "organizations" ("status");
CREATE INDEX "idx_organizations_slug" ON "organizations" ("slug");

-- ============================================================================
-- USERS
-- ============================================================================

CREATE TABLE "users" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "email" VARCHAR(255) NOT NULL UNIQUE,
  "passwordHash" VARCHAR(255) NOT NULL,
  "firstName" VARCHAR(100) NOT NULL,
  "lastName" VARCHAR(100) NOT NULL,
  "middleName" VARCHAR(100),
  "phoneNumber" VARCHAR(50),
  "avatarUrl" TEXT,
  "status" "UserStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
  "emailVerifiedAt" TIMESTAMPTZ,
  "phoneVerifiedAt" TIMESTAMPTZ,
  "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
  "mfaSecret" VARCHAR(255),
  "lastLoginAt" TIMESTAMPTZ,
  "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  "lockedUntil" TIMESTAMPTZ,
  "preferences" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "deletedAt" TIMESTAMPTZ
);

CREATE INDEX "idx_users_email" ON "users" ("email");
CREATE INDEX "idx_users_status" ON "users" ("status");

-- ============================================================================
-- USER ORGANIZATIONS (membership)
-- ============================================================================

CREATE TABLE "user_organizations" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "organizationId" UUID NOT NULL REFERENCES "organizations" ("id") ON DELETE CASCADE,
  "roleId" UUID REFERENCES "roles" ("id") ON DELETE SET NULL,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "joinedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "leftAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("userId", "organizationId")
);

CREATE INDEX "idx_user_orgs_org" ON "user_organizations" ("organizationId");
CREATE INDEX "idx_user_orgs_user" ON "user_organizations" ("userId");
CREATE INDEX "idx_user_orgs_role" ON "user_organizations" ("roleId");

-- ============================================================================
-- ROLES
-- ============================================================================

CREATE TABLE "roles" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "organizationId" UUID NOT NULL REFERENCES "organizations" ("id") ON DELETE CASCADE,
  "name" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "type" "RoleType" NOT NULL,
  "scope" "PermissionScope" NOT NULL DEFAULT 'ORGANIZATION',
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "deletedAt" TIMESTAMPTZ,
  UNIQUE ("organizationId", "name")
);

CREATE INDEX "idx_roles_org" ON "roles" ("organizationId");
CREATE INDEX "idx_roles_type" ON "roles" ("type");

-- ============================================================================
-- PERMISSIONS
-- ============================================================================

CREATE TABLE "permissions" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "code" VARCHAR(100) NOT NULL UNIQUE,
  "name" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "category" VARCHAR(50) NOT NULL,
  "scope" "PermissionScope" NOT NULL DEFAULT 'ORGANIZATION',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX "idx_permissions_category" ON "permissions" ("category");

-- ============================================================================
-- ROLE PERMISSIONS (join)
-- ============================================================================

CREATE TABLE "role_permissions" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "roleId" UUID NOT NULL REFERENCES "roles" ("id") ON DELETE CASCADE,
  "permissionId" UUID NOT NULL REFERENCES "permissions" ("id") ON DELETE CASCADE,
  "grantedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "grantedBy" UUID,
  UNIQUE ("roleId", "permissionId")
);

-- ============================================================================
-- AUDIT LOGS
-- ============================================================================

CREATE TABLE "audit_logs" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "organizationId" UUID NOT NULL REFERENCES "organizations" ("id") ON DELETE CASCADE,
  "userId" UUID REFERENCES "users" ("id") ON DELETE SET NULL,
  "action" VARCHAR(100) NOT NULL,
  "entityType" VARCHAR(100),
  "entityId" VARCHAR(100),
  "oldValues" JSONB,
  "newValues" JSONB,
  "metadata" JSONB,
  "ipAddress" VARCHAR(45),
  "userAgent" TEXT,
  "requestId" VARCHAR(100),
  "severity" VARCHAR(20) NOT NULL DEFAULT 'INFO',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX "idx_audit_logs_org_created" ON "audit_logs" ("organizationId", "createdAt");
CREATE INDEX "idx_audit_logs_org_entity" ON "audit_logs" ("organizationId", "entityType", "entityId");
CREATE INDEX "idx_audit_logs_org_action" ON "audit_logs" ("organizationId", "action");
CREATE INDEX "idx_audit_logs_user_created" ON "audit_logs" ("userId", "createdAt");

-- ============================================================================
-- NOTIFICATIONS
-- ============================================================================

CREATE TABLE "notifications" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "organizationId" UUID NOT NULL REFERENCES "organizations" ("id") ON DELETE CASCADE,
  "userId" UUID NOT NULL REFERENCES "users" ("id") ON DELETE CASCADE,
  "type" VARCHAR(50) NOT NULL,
  "title" VARCHAR(255) NOT NULL,
  "message" TEXT NOT NULL,
  "data" JSONB,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "readAt" TIMESTAMPTZ,
  "priority" VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX "idx_notifications_org_user_read" ON "notifications" ("organizationId", "userId", "isRead");
CREATE INDEX "idx_notifications_org_created" ON "notifications" ("organizationId", "createdAt");

-- ============================================================================
-- SYSTEM SETTINGS
-- ============================================================================

CREATE TABLE "system_settings" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "key" VARCHAR(100) NOT NULL UNIQUE,
  "value" JSONB NOT NULL,
  "description" TEXT,
  "category" VARCHAR(50) NOT NULL,
  "isPublic" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX "idx_system_settings_category" ON "system_settings" ("category");

-- ============================================================================
-- ORGANIZATION SETTINGS
-- ============================================================================

CREATE TABLE "organization_settings" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "organizationId" UUID NOT NULL REFERENCES "organizations" ("id") ON DELETE CASCADE,
  "key" VARCHAR(100) NOT NULL,
  "value" JSONB NOT NULL,
  "description" TEXT,
  "category" VARCHAR(50),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("organizationId", "key")
);

CREATE INDEX "idx_org_settings_org_cat" ON "organization_settings" ("organizationId", "category");

-- ============================================================================
-- EMPLOYEES (placeholder for Phase 1)
-- ============================================================================

CREATE TABLE "employees" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "organizationId" UUID NOT NULL REFERENCES "organizations" ("id") ON DELETE CASCADE,
  "userId" UUID UNIQUE REFERENCES "users" ("id") ON DELETE SET NULL,
  "employeeNumber" VARCHAR(50) NOT NULL,
  "firstName" VARCHAR(100) NOT NULL,
  "lastName" VARCHAR(100) NOT NULL,
  "middleName" VARCHAR(100),
  "email" VARCHAR(255) NOT NULL,
  "personalEmail" VARCHAR(255),
  "phoneNumber" VARCHAR(50),
  "dateOfBirth" TIMESTAMPTZ,
  "gender" VARCHAR(20),
  "civilStatus" VARCHAR(20),
  "nationality" VARCHAR(50),
  "address" TEXT,
  "city" VARCHAR(100),
  "province" VARCHAR(100),
  "postalCode" VARCHAR(20),
  "country" VARCHAR(100) NOT NULL DEFAULT 'Philippines',
  "emergencyContactName" VARCHAR(200),
  "emergencyContactPhone" VARCHAR(50),
  "emergencyContactRelation" VARCHAR(50),
  "profilePhotoUrl" TEXT,
  "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
  "hiredAt" TIMESTAMPTZ NOT NULL,
  "regularizedAt" TIMESTAMPTZ,
  "resignedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "deletedAt" TIMESTAMPTZ,
  UNIQUE ("organizationId", "employeeNumber")
);

CREATE INDEX "idx_employees_org_status" ON "employees" ("organizationId", "status");
CREATE INDEX "idx_employees_org_email" ON "employees" ("organizationId", "email");

-- ============================================================================
-- CLIENTS (placeholder for Phase 2)
-- ============================================================================

CREATE TABLE "clients" (
  "id" UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  "organizationId" UUID NOT NULL REFERENCES "organizations" ("id") ON DELETE CASCADE,
  "name" VARCHAR(255) NOT NULL,
  "code" VARCHAR(50) NOT NULL,
  "contactPerson" VARCHAR(200),
  "contactEmail" VARCHAR(255),
  "contactPhone" VARCHAR(50),
  "address" TEXT,
  "city" VARCHAR(100),
  "province" VARCHAR(100),
  "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
  "notes" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "deletedAt" TIMESTAMPTZ,
  UNIQUE ("organizationId", "code")
);

CREATE INDEX "idx_clients_org_status" ON "clients" ("organizationId", "status");

-- ============================================================================
-- ROW-LEVEL SECURITY POLICIES
-- ============================================================================
-- Enable RLS on all tenant-scoped tables
-- All policy checks use current_tenant_id() to filter by organization

ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "role_permissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organization_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "employees" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "clients" ENABLE ROW LEVEL SECURITY;

-- Organization isolation: users can only see their own organization
CREATE POLICY "org_isolation" ON "organizations"
  FOR ALL
  USING ("id" = current_tenant_id());

-- User organization: can see memberships for their org
CREATE POLICY "uo_isolation" ON "user_organizations"
  FOR ALL
  USING ("organizationId" = current_tenant_id());

-- Roles
CREATE POLICY "role_isolation" ON "roles"
  FOR ALL
  USING ("organizationId" = current_tenant_id());

-- Role permissions
CREATE POLICY "rp_isolation" ON "role_permissions"
  FOR ALL
  USING ("roleId" IN (SELECT "id" FROM "roles" WHERE "organizationId" = current_tenant_id()));

-- Audit logs
CREATE POLICY "audit_isolation" ON "audit_logs"
  FOR ALL
  USING ("organizationId" = current_tenant_id());

-- Notifications
CREATE POLICY "notif_isolation" ON "notifications"
  FOR ALL
  USING ("organizationId" = current_tenant_id());

-- Org settings
CREATE POLICY "orgset_isolation" ON "organization_settings"
  FOR ALL
  USING ("organizationId" = current_tenant_id());

-- Employees
CREATE POLICY "emp_isolation" ON "employees"
  FOR ALL
  USING ("organizationId" = current_tenant_id());

-- Clients
CREATE POLICY "client_isolation" ON "clients"
  FOR ALL
  USING ("organizationId" = current_tenant_id());

-- ============================================================================
-- SEED PERMISSIONS (Phase 0 base set)
-- ============================================================================

INSERT INTO "permissions" ("code", "name", "category", "scope", "description") VALUES
  -- Organization
  ('org:read', 'View Organization', 'organization', 'ORGANIZATION', 'View organization profile and settings'),
  ('org:update', 'Update Organization', 'organization', 'ORGANIZATION', 'Edit organization profile and settings'),
  -- Users
  ('user:read', 'View Users', 'user', 'ORGANIZATION', 'View user accounts in organization'),
  ('user:create', 'Create User', 'user', 'ORGANIZATION', 'Invite/create user accounts'),
  ('user:update', 'Update User', 'user', 'ORGANIZATION', 'Edit user accounts'),
  ('user:delete', 'Deactivate User', 'user', 'ORGANIZATION', 'Deactivate user accounts'),
  -- Roles
  ('role:read', 'View Roles', 'role', 'ORGANIZATION', 'View roles and permissions'),
  ('role:create', 'Create Role', 'role', 'ORGANIZATION', 'Create custom roles'),
  ('role:update', 'Update Role', 'role', 'ORGANIZATION', 'Edit roles and permissions'),
  ('role:delete', 'Delete Role', 'role', 'ORGANIZATION', 'Delete custom roles'),
  -- Audit
  ('audit:read', 'View Audit Logs', 'audit', 'ORGANIZATION', 'Access audit trail'),
  -- Payroll (Phase 8+)
  ('payroll:read', 'View Payroll', 'payroll', 'ORGANIZATION', 'View payroll data'),
  ('payroll:calculate', 'Calculate Payroll', 'payroll', 'ORGANIZATION', 'Run payroll calculations'),
  ('payroll:finalize', 'Finalize Payroll', 'payroll', 'ORGANIZATION', 'Finalize and lock payroll'),
  ('payroll:adjust', 'Adjust Payroll', 'payroll', 'ORGANIZATION', 'Create controlled payroll adjustments'),
  -- Employee (Phase 1+)
  ('employee:read', 'View Employees', 'employee', 'ORGANIZATION', 'View employee records'),
  ('employee:create', 'Create Employee', 'employee', 'ORGANIZATION', 'Create employee records'),
  ('employee:update', 'Update Employee', 'employee', 'ORGANIZATION', 'Edit employee records'),
  ('employee:import', 'Import Employees', 'employee', 'ORGANIZATION', 'Bulk import employees via Excel'),
  -- Client (Phase 2+)
  ('client:read', 'View Clients', 'client', 'ORGANIZATION', 'View client records'),
  ('client:create', 'Create Client', 'client', 'ORGANIZATION', 'Create client records'),
  ('client:update', 'Update Client', 'client', 'ORGANIZATION', 'Edit client records'),
  -- Task (Phase 3+)
  ('task:read', 'View Tasks', 'task', 'ORGANIZATION', 'View tasks'),
  ('task:create', 'Create Task', 'task', 'ORGANIZATION', 'Create tasks'),
  ('task:update', 'Update Task', 'task', 'ORGANIZATION', 'Edit tasks'),
  ('task:approve', 'Approve Task', 'task', 'ORGANIZATION', 'Approve task completion'),
  -- Time (Phase 6+)
  ('attendance:read', 'View Attendance', 'attendance', 'ORGANIZATION', 'View attendance records'),
  ('attendance:manage', 'Manage Attendance', 'attendance', 'ORGANIZATION', 'Manage attendance corrections'),
  -- Leave/OT (Phase 7+)
  ('leave:read', 'View Leave', 'leave', 'ORGANIZATION', 'View leave requests'),
  ('leave:approve', 'Approve Leave', 'leave', 'ORGANIZATION', 'Approve leave requests'),
  ('ot:read', 'View Overtime', 'overtime', 'ORGANIZATION', 'View overtime requests'),
  ('ot:approve', 'Approve Overtime', 'overtime', 'ORGANIZATION', 'Approve overtime requests')
ON CONFLICT ("code") DO NOTHING;

-- ============================================================================
-- SEED DEFAULT ROLES
-- ============================================================================

-- These are created per-organization in the seed script
-- System-level roles are templates

-- Ensure performance for tenant-scoped queries
ANALYZE "organizations";
ANALYZE "user_organizations";
ANALYZE "roles";
ANALYZE "audit_logs";
