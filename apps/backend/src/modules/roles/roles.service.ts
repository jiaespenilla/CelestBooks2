/**
 * Roles Service
 * Role and permission management
 */

import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RoleType, PermissionScope } from '@celestpulse/prisma';

import { CreateRoleDto, UpdateRoleDto, AssignPermissionsDto } from './dto';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(organizationId: string) {
    return this.prisma.role.findMany({
      where: { organizationId, deletedAt: null },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { userOrganizations: true } },
      },
      orderBy: { priority: 'desc' },
    });
  }

  async findById(organizationId: string, roleId: string) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: { permissions: { include: { permission: true } } },
    });

    if (!role || role.organizationId !== organizationId) {
      throw new NotFoundException('Role not found');
    }

    return role;
  }

  async findPermissions() {
    return this.prisma.permission.findMany({
      orderBy: [{ category: 'asc' }, { code: 'asc' }],
    });
  }

  async getPermissionsByCategory() {
    const permissions = await this.findPermissions();
    return permissions.reduce((acc, perm) => {
      if (!acc[perm.category]) acc[perm.category] = [];
      acc[perm.category].push(perm);
      return acc;
    }, {} as Record<string, any[]>);
  }

  async create(organizationId: string, dto: CreateRoleDto, createdBy: string) {
    // Check name uniqueness
    const existing = await this.prisma.role.findFirst({
      where: { organizationId, name: dto.name },
    });
    if (existing) {
      throw new ConflictException('Role name already exists');
    }

    const role = await this.prisma.role.create({
      data: {
        organizationId,
        name: dto.name,
        description: dto.description,
        type: dto.type || RoleType.EMPLOYEE,
        scope: dto.scope || PermissionScope.ORGANIZATION,
        isSystem: false,
        isDefault: false,
        priority: dto.priority || 0,
      },
    });

    // Assign permissions
    if (dto.permissionIds?.length) {
      await this.assignPermissions(role.id, { permissionIds: dto.permissionIds }, createdBy);
    }

    await this.auditService.log({
      action: 'role.create',
      entityType: 'Role',
      entityId: role.id,
      userId: createdBy,
      organizationId,
      newValues: { name: role.name, type: role.type, scope: role.scope, permissions: dto.permissionIds },
      severity: 'INFO',
    });

    return this.findById(organizationId, role.id);
  }

  async update(organizationId: string, roleId: string, dto: UpdateRoleDto, updatedBy: string) {
    const existing = await this.findById(organizationId, roleId);

    // Prevent modifying system roles
    if (existing.isSystem) {
      throw new ForbiddenException('Cannot modify system roles');
    }

    // Check name uniqueness if changing
    if (dto.name && dto.name !== existing.name) {
      const nameExists = await this.prisma.role.findFirst({
        where: { organizationId, name: dto.name, id: { not: roleId } },
      });
      if (nameExists) {
        throw new ConflictException('Role name already exists');
      }
    }

    const updated = await this.prisma.role.update({
      where: { id: roleId },
      data: {
        name: dto.name,
        description: dto.description,
        scope: dto.scope,
        priority: dto.priority,
      },
    });

    await this.auditService.log({
      action: 'role.update',
      entityType: 'Role',
      entityId: roleId,
      userId: updatedBy,
      organizationId,
      oldValues: { name: existing.name, description: existing.description, scope: existing.scope, priority: existing.priority },
      newValues: dto,
      severity: 'INFO',
    });

    return this.findById(organizationId, roleId);
  }

  async delete(organizationId: string, roleId: string, deletedBy: string) {
    const existing = await this.findById(organizationId, roleId);

    // Prevent deleting system roles
    if (existing.isSystem) {
      throw new ForbiddenException('Cannot delete system roles');
    }

    // Check if role is assigned to users
    const userCount = await this.prisma.userOrganization.count({
      where: { roleId, leftAt: null },
    });
    if (userCount > 0) {
      throw new ConflictException(`Role is assigned to ${userCount} user(s). Reassign them first.`);
    }

    await this.prisma.role.update({
      where: { id: roleId },
      data: { deletedAt: new Date() },
    });

    await this.auditService.log({
      action: 'role.delete',
      entityType: 'Role',
      entityId: roleId,
      userId: deletedBy,
      organizationId,
      oldValues: { name: existing.name },
      severity: 'WARNING',
    });

    return { message: 'Role deleted' };
  }

  async assignPermissions(roleId: string, dto: AssignPermissionsDto, updatedBy: string) {
    const role = await this.prisma.role.findUnique({ where: { id: roleId } });
    if (!role) throw new NotFoundException('Role not found');

    // Verify permissions exist
    const permissions = await this.prisma.permission.findMany({
      where: { id: { in: dto.permissionIds } },
    });
    if (permissions.length !== dto.permissionIds.length) {
      throw new NotFoundException('One or more permissions not found');
    }

    // Replace all permissions
    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });

      for (const permId of dto.permissionIds) {
        await tx.rolePermission.create({
          data: { roleId, permissionId: permId, grantedBy: updatedBy },
        });
      }
    });

    await this.auditService.log({
      action: 'role.permissions.assign',
      entityType: 'Role',
      entityId: roleId,
      userId: updatedBy,
      organizationId: role.organizationId,
      newValues: { permissionIds: dto.permissionIds },
      severity: 'INFO',
    });

    return this.findById(role.organizationId, roleId);
  }

  async getDefaultRoles(organizationId: string) {
    return this.prisma.role.findMany({
      where: { organizationId, isDefault: true, deletedAt: null },
      include: { permissions: { include: { permission: true } } },
    });
  }
}