/**
 * Roles Guard
 * Enforces RBAC permissions based on user role and permission scopes
 */

import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../services/prisma.service';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { PermissionScope } from '@celestpulse/prisma';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // No permissions required - public or just authenticated
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const authUser = request.user; // JwtStrategy returns { user, organization, role, userOrgId }

    if (!authUser || !authUser.user || !authUser.organization) {
      throw new ForbiddenException('Authentication required');
    }

    // Get user's effective permissions for this organization
    const userPermissions = await this.getUserPermissions(authUser.user.id, authUser.organization.id);

    // Check if user has all required permissions
    const hasPermission = requiredPermissions.every((perm) => userPermissions.includes(perm));

    if (!hasPermission) {
      throw new ForbiddenException({
        message: 'Insufficient permissions',
        required: requiredPermissions,
        current: userPermissions,
      });
    }

    return true;
  }

  private async getUserPermissions(userId: string, organizationId: string): Promise<string[]> {
    // Get user's roles in the organization
    const userOrgs = await this.prisma.userOrganization.findMany({
      where: { userId, organizationId, leftAt: null },
      include: {
        role: {
          include: {
            permissions: { include: { permission: true } },
          },
        },
      },
    });

    const permissions = new Set<string>();

    for (const uo of userOrgs) {
      if (uo.role) {
        for (const rp of uo.role.permissions) {
          // Check permission scope
          if (this.canUsePermission(uo.role.scope, uo.role)) {
            permissions.add(rp.permission.code);
          }
        }
      }
    }

    return Array.from(permissions);
  }

  private canUsePermission(scope: PermissionScope, role: any): boolean {
    // For now, ORGANIZATION scope is allowed if user has the role
    // DEPARTMENT and SELF scopes would need additional context (departmentId, etc.)
    // This is a simplified implementation - expand based on needs
    return scope === 'ORGANIZATION' || scope === 'GLOBAL';
  }
}