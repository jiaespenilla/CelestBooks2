/**
 * Prisma Service with RLS-aware Tenant Context
 *
 * Implements multi-tenancy via PostgreSQL GUC (Grand Unified Configuration):
 * - Each request sets `SET LOCAL app.tenant_id = 'organization-uuid'`
 * - RLS policies filter by `current_setting('app.tenant_id')::uuid`
 * - Works with Prisma connection pooling (doesn't require superuser)
 */

import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { TenantPrismaClient, createTenantPrismaClient } from '@celestpulse/prisma';

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  private readonly client: TenantPrismaClient;

  constructor() {
    this.client = createTenantPrismaClient();
  }

  // Expose the raw client for advanced usage
  get $client(): TenantPrismaClient {
    return this.client;
  }

  // Delegate all PrismaClient methods to the wrapped client
  get user() { return this.client.user; }
  get organization() { return this.client.organization; }
  get userOrganization() { return this.client.userOrganization; }
  get role() { return this.client.role; }
  get permission() { return this.client.permission; }
  get rolePermission() { return this.client.rolePermission; }
  get auditLog() { return this.client.auditLog; }
  get notification() { return this.client.notification; }
  get systemSetting() { return this.client.systemSetting; }
  get organizationSetting() { return this.client.organizationSetting; }
  get employee() { return this.client.employee; }
  get clientModel() { return this.client.client; }
  get refreshToken() { return (this.client as any).refreshToken; }
  get $queryRaw() { return this.client.$queryRaw.bind(this.client); }
  get $executeRaw() { return this.client.$executeRaw.bind(this.client); }
  get $transaction() { return this.client.$transaction.bind(this.client); }

  async onModuleInit() {
    try {
      await this.client.$connect();
      this.logger.log('✅ Database connected');
    } catch (error) {
      this.logger.error('❌ Database connection failed', error);
      throw error;
    }
  }

  async onModuleDestroy() {
    await this.client.$disconnect();
    this.logger.log('🔌 Database disconnected');
  }

  /**
   * Enable graceful shutdown hooks for the application
   */
  async enableShutdownHooks(app: { close: () => Promise<void> }) {
    // Note: $on is not available on TenantPrismaClient type
    // In production, use proper graceful shutdown mechanism
  }

  /**
   * Set tenant context for the current request/transaction
   * Must be called within a request scope (guarded by TenantContextInterceptor)
   */
  setTenantContext(tenantId: string) {
    return this.client.$setTenantContext(tenantId);
  }

  /**
   * Clear tenant context
   */
  clearTenantContext() {
    return this.client.$clearTenantContext();
  }

  /**
   * Get current tenant context
   */
  getTenantContext(): string | null {
    return this.client.$getTenantContext();
  }

  /**
   * Execute callback with tenant context
   */
  withTenantContext<T>(tenantId: string, callback: (client: TenantPrismaClient) => Promise<T>): Promise<T> {
    return this.client.$withTenantContext(tenantId, callback);
  }

  /**
   * Execute within a transaction with tenant context propagated
   */
  async transaction<T>(
    fn: (client: TenantPrismaClient) => Promise<T>,
    options?: { maxWait?: number; timeout?: number }
  ): Promise<T> {
    return this.client.$transaction(fn, options);
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}