/**
 * Tenant Context Service
 * Manages organization context per request for multi-tenancy
 * Works with RLS (Row Level Security) via PostgreSQL GUC
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../common/services/prisma.service';

@Injectable()
export class TenantContextService {
  private readonly logger = new Logger(TenantContextService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Set the tenant context for the current request
   * This sets the PostgreSQL GUC `app.tenant_id` for RLS policies
   */
  async setTenantContext(tenantId: string): Promise<void> {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }
    await this.prisma.setTenantContext(tenantId);
  }

  /**
   * Clear the tenant context
   */
  async clearTenantContext(): Promise<void> {
    await this.prisma.clearTenantContext();
  }

  /**
   * Get the current tenant context
   */
  getTenantContext(): string | null {
    return this.prisma.getTenantContext();
  }

  /**
   * Execute a callback with tenant context set
   * Automatically restores previous context
   */
  async withTenantContext<T>(tenantId: string, callback: () => Promise<T>): Promise<T> {
    const previousContext = this.getTenantContext();

    try {
      await this.setTenantContext(tenantId);
      return await callback();
    } finally {
      if (previousContext) {
        await this.setTenantContext(previousContext);
      } else {
        await this.clearTenantContext();
      }
    }
  }

  /**
   * Validate that the user has access to the tenant
   */
  async validateTenantAccess(userId: string, tenantId: string): Promise<boolean> {
    const membership = await this.prisma.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: tenantId,
        },
      },
      select: { id: true, leftAt: true },
    });

    return !!membership && !membership.leftAt;
  }

  /**
   * Get user's role in a specific organization
   */
  async getUserRoleInOrg(userId: string, tenantId: string) {
    return this.prisma.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: tenantId,
        },
      },
      include: { role: true },
    });
  }
}