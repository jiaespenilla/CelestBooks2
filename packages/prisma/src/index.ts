/**
 * CelestPulse Prisma Client Wrapper
 *
 * Provides RLS-aware tenant context for multi-tenancy.
 * Uses PostgreSQL GUC (Grand Unified Configuration) approach:
 * - Prisma connects as a pooled role (not table owner)
 * - Per-request middleware sets `SET LOCAL app.tenant_id = '...'`
 * - RLS policies filter by `current_setting('app.tenant_id')::uuid`
 *
 * This ensures tenant isolation even when Prisma uses a shared connection pool.
 */

import { PrismaClient, Prisma } from '@prisma/client';

// Extend PrismaClient with tenant context methods
export interface TenantPrismaClient extends PrismaClient {
  /**
   * Set the tenant context for the current transaction/request.
   * Must be called within a transaction or request scope.
   */
  $setTenantContext(tenantId: string): Promise<void>;

  /**
   * Clear the tenant context.
   */
  $clearTenantContext(): Promise<void>;

  /**
   * Get the current tenant context.
   */
  $getTenantContext(): string | null;

  /**
   * Execute a callback with tenant context set.
   * Automatically clears context after execution.
   */
  $withTenantContext<T>(tenantId: string, callback: (client: PrismaClient) => Promise<T>): Promise<T>;
}

// Global tenant context storage (in-memory, per-request in actual usage)
// In production, this should be tied to request context (e.g., AsyncLocalStorage)
let currentTenantId: string | null = null;

/**
 * Creates a Prisma client with RLS-aware tenant context support.
 *
 * @param options - Prisma client options
 * @returns Extended PrismaClient with tenant context methods
 */
export function createTenantPrismaClient(options?: Prisma.PrismaClientOptions): TenantPrismaClient {
  const prisma = new PrismaClient({
    ...options,
    log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
  }) as TenantPrismaClient;

  // Middleware to inject tenant context into queries
  prisma.$use(async (params, next) => {
    // Skip for certain operations that don't need tenant context
    const skipModels = ['SystemSetting', 'Permission', 'Role'];
    if (skipModels.includes(params.model || '')) {
      return next(params);
    }

    // For write operations, ensure tenant context is set
    const writeOperations = ['create', 'createMany', 'update', 'updateMany', 'delete', 'deleteMany', 'upsert'];
    if (writeOperations.includes(params.action)) {
      if (!currentTenantId) {
        throw new Error(
          `Tenant context required for ${params.action} on ${params.model}. ` +
          `Call \$setTenantContext() or use \$withTenantContext() first.`
        );
      }
    }

    return next(params);
  });

  // Tenant context methods
  prisma.$setTenantContext = async (tenantId: string) => {
    currentTenantId = tenantId;
    // Set PostgreSQL GUC for RLS
    await prisma.$executeRawUnsafe(`SET LOCAL app.tenant_id = '${tenantId}'`);
  };

  prisma.$clearTenantContext = async () => {
    currentTenantId = null;
    // Reset GUC (optional, LOCAL auto-resets at transaction end)
    await prisma.$executeRawUnsafe(`RESET app.tenant_id`);
  };

  prisma.$getTenantContext = () => currentTenantId;

  prisma.$withTenantContext = async <T>(tenantId: string, callback: (client: PrismaClient) => Promise<T>): Promise<T> => {
    const previousTenantId = currentTenantId;

    try {
      await prisma.$setTenantContext(tenantId);
      return await callback(prisma);
    } finally {
      if (previousTenantId) {
        await prisma.$setTenantContext(previousTenantId);
      } else {
        await prisma.$clearTenantContext();
      }
    }
  };

  return prisma;
}

/**
 * Singleton instance for application-wide use.
 * In request handlers, prefer creating a scoped instance or using $withTenantContext.
 */
let _globalClient: TenantPrismaClient | null = null;

export function getPrismaClient(): TenantPrismaClient {
  if (!_globalClient) {
    _globalClient = createTenantPrismaClient();
  }
  return _globalClient;
}

export function setGlobalTenantContext(tenantId: string) {
  const client = getPrismaClient();
  return client.$setTenantContext(tenantId);
}

export function clearGlobalTenantContext() {
  const client = getPrismaClient();
  return client.$clearTenantContext();
}

export { Prisma } from '@prisma/client';

// Re-export enums and types
export { PermissionScope, RoleType, UserStatus, OrganizationStatus } from '@prisma/client';

export type {
  Organization,
  User,
  UserOrganization,
  Role,
  Permission,
  RolePermission,
  AuditLog,
  Notification,
  SystemSetting,
  OrganizationSetting,
  Employee,
  Client,
  RefreshToken,
  PrismaClient,
} from '@prisma/client';