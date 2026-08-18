/**
 * Users Service
 * User management within organization context
 */

import { Injectable, NotFoundException, ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { AuditService } from '../audit/audit.service';
import * as bcrypt from 'bcryptjs';

import { CreateUserDto, UpdateUserDto, UpdateUserStatusDto, AssignRoleDto } from './dto';
import { UserStatus, RoleType } from '@celestpulse/prisma';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findAll(organizationId: string, options: { page?: number; limit?: number; search?: string; status?: string } = {}) {
    const { page = 1, limit = 20, search, status } = options;
    const skip = (page - 1) * limit;

    const where: any = { organizationId, leftAt: null };

    if (status) {
      where.user = { status: status as UserStatus };
    }

    if (search) {
      where.OR = [
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { user: { firstName: { contains: search, mode: 'insensitive' } } },
        { user: { lastName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    if (search) {
      where.OR = [
        { user: { email: { contains: search, mode: 'insensitive' } } },
        { user: { firstName: { contains: search, mode: 'insensitive' } } },
        { user: { lastName: { contains: search, mode: 'insensitive' } } },
      ];
    }

    const [users, total] = await Promise.all([
      this.prisma.userOrganization.findMany({
        where,
        skip,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              middleName: true,
              phoneNumber: true,
              avatarUrl: true,
              status: true,
              emailVerifiedAt: true,
              mfaEnabled: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
          role: true,
        },
        orderBy: { joinedAt: 'desc' },
      }),
      this.prisma.userOrganization.count({ where }),
    ]);

    return {
      data: users,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(organizationId: string, userId: string) {
    const userOrg = await this.prisma.userOrganization.findUnique({
      where: { userId_organizationId: { userId, organizationId } },
      include: { user: true, role: true },
    });

    if (!userOrg || userOrg.leftAt) {
      throw new NotFoundException('User not found in this organization');
    }

    return userOrg;
  }

  async create(organizationId: string, dto: CreateUserDto, createdBy: string) {
    // Check if email exists globally
    const existingUser = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Verify role exists in organization
    const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
    if (!role || role.organizationId !== organizationId) {
      throw new NotFoundException('Role not found');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const result = await this.prisma.transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          middleName: dto.middleName,
          phoneNumber: dto.phoneNumber,
          status: UserStatus.PENDING_VERIFICATION,
        },
      });

      await tx.userOrganization.create({
        data: {
          userId: user.id,
          organizationId,
          roleId: dto.roleId,
          isPrimary: false,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          userId: createdBy,
          action: 'user.create',
          entityType: 'User',
          entityId: user.id,
          newValues: { email: user.email, firstName: user.firstName, lastName: user.lastName, roleId: dto.roleId },
          severity: 'INFO',
        },
      });

      return { user, userOrg: { userId: user.id, organizationId, roleId: dto.roleId } };
    });

    return this.findById(organizationId, result.user.id);
  }

  async update(organizationId: string, userId: string, dto: UpdateUserDto, updatedBy: string) {
    const existing = await this.findById(organizationId, userId);

    const updateData: any = {};
    if (dto.firstName) updateData.firstName = dto.firstName;
    if (dto.lastName) updateData.lastName = dto.lastName;
    if (dto.middleName !== undefined) updateData.middleName = dto.middleName;
    if (dto.phoneNumber !== undefined) updateData.phoneNumber = dto.phoneNumber;
    if (dto.avatarUrl !== undefined) updateData.avatarUrl = dto.avatarUrl;

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    await this.auditService.log({
      action: 'user.update',
      entityType: 'User',
      entityId: userId,
      userId: updatedBy,
      organizationId,
      oldValues: { firstName: existing.user.firstName, lastName: existing.user.lastName, phoneNumber: existing.user.phoneNumber },
      newValues: updateData,
      severity: 'INFO',
    });

    return this.findById(organizationId, userId);
  }

  async updateStatus(organizationId: string, userId: string, dto: UpdateUserStatusDto, updatedBy: string) {
    await this.findById(organizationId, userId);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status: dto.status },
    });

    await this.auditService.log({
      action: 'user.status.update',
      entityType: 'User',
      entityId: userId,
      userId: updatedBy,
      organizationId,
      oldValues: { status: 'previous' },
      newValues: { status: dto.status },
      severity: dto.status === 'SUSPENDED' ? 'WARNING' : 'INFO',
    });

    return this.findById(organizationId, userId);
  }

  async assignRole(organizationId: string, userId: string, dto: AssignRoleDto, updatedBy: string) {
    const existing = await this.findById(organizationId, userId);

    // Verify role exists in organization
    const role = await this.prisma.role.findUnique({ where: { id: dto.roleId } });
    if (!role || role.organizationId !== organizationId) {
      throw new NotFoundException('Role not found');
    }

    const updated = await this.prisma.userOrganization.update({
      where: { userId_organizationId: { userId, organizationId } },
      data: { roleId: dto.roleId },
    });

    await this.auditService.log({
      action: 'user.role.assign',
      entityType: 'UserOrganization',
      entityId: updated.id,
      userId: updatedBy,
      organizationId,
      oldValues: { roleId: existing.roleId },
      newValues: { roleId: dto.roleId },
      severity: 'INFO',
    });

    return this.findById(organizationId, userId);
  }

  async removeFromOrganization(organizationId: string, userId: string, removedBy: string) {
    const existing = await this.findById(organizationId, userId);

    // Prevent removing the last org admin
    if (existing.role?.type === RoleType.ORG_ADMIN) {
      const adminCount = await this.prisma.userOrganization.count({
        where: { organizationId, role: { type: RoleType.ORG_ADMIN }, leftAt: null },
      });
      if (adminCount <= 1) {
        throw new ForbiddenException('Cannot remove the last Organization Admin');
      }
    }

    const updated = await this.prisma.userOrganization.update({
      where: { userId_organizationId: { userId, organizationId } },
      data: { leftAt: new Date() },
    });

    await this.auditService.log({
      action: 'user.remove_from_org',
      entityType: 'UserOrganization',
      entityId: updated.id,
      userId: removedBy,
      organizationId,
      oldValues: { roleId: existing.roleId, isPrimary: existing.isPrimary },
      severity: 'WARNING',
    });

    return { message: 'User removed from organization' };
  }

  async getUserPermissions(organizationId: string, userId: string) {
    const userOrg = await this.findById(organizationId, userId);

    if (!userOrg.roleId) {
      return [];
    }

    const rolePermissions = await this.prisma.rolePermission.findMany({
      where: { roleId: userOrg.roleId },
      include: { permission: true },
    });

    return rolePermissions.map((rp) => rp.permission.code);
  }
}