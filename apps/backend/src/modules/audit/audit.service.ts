/**
 * Audit Service
 * Centralized audit logging for sensitive operations
 * Automatically captures context (user, org, IP, request ID)
 */

import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';

export interface AuditLogInput {
  action: string;
  entityType?: string;
  entityId?: string;
  userId?: string;
  organizationId?: string;
  oldValues?: any;
  newValues?: any;
  metadata?: any;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  severity?: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Log an audit event
   * Safe to call from anywhere - handles missing context gracefully
   */
  async log(input: AuditLogInput): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          organizationId: input.organizationId || 'system',
          userId: input.userId,
          action: input.action,
          entityType: input.entityType || 'Unknown',
          entityId: input.entityId,
          oldValues: input.oldValues ? JSON.parse(JSON.stringify(input.oldValues)) : null,
          newValues: input.newValues ? JSON.parse(JSON.stringify(input.newValues)) : null,
          metadata: input.metadata ? JSON.parse(JSON.stringify(input.metadata)) : null,
          ipAddress: input.ipAddress,
          userAgent: input.userAgent,
          requestId: input.requestId,
          severity: input.severity || 'INFO',
        },
      });
    } catch (error) {
      // Never throw from audit logging - log and continue
      this.logger.error('Failed to write audit log', error);
    }
  }

  /**
   * Log with automatic context from request
   */
  async logFromRequest(
    request: any,
    action: string,
    entityType: string,
    entityId: string,
    changes?: { old?: any; new?: any },
  ): Promise<void> {
    const user = request.user?.user;
    const org = request.user?.organization;

    await this.log({
      action,
      entityType,
      entityId,
      userId: user?.id,
      organizationId: org?.id,
      oldValues: changes?.old,
      newValues: changes?.new,
      ipAddress: request.ip,
      userAgent: request.headers['user-agent'],
      requestId: request.headers['x-request-id'] || request.id,
    });
  }

  /**
   * Query audit logs with filtering
   */
  async findAll(
    organizationId: string,
    options: {
      page?: number;
      limit?: number;
      action?: string;
      entityType?: string;
      entityId?: string;
      userId?: string;
      severity?: string;
      startDate?: Date;
      endDate?: Date;
    } = {},
  ) {
    const { page = 1, limit = 50, action, entityType, entityId, userId, severity, startDate, endDate } = options;
    const skip = (page - 1) * limit;

    const where: any = { organizationId };

    if (action) where.action = { contains: action, mode: 'insensitive' };
    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;
    if (userId) where.userId = userId;
    if (severity) where.severity = severity;
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = startDate;
      if (endDate) where.createdAt.lte = endDate;
    }

    const [logs, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        include: {
          user: { select: { id: true, email: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data: logs,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  /**
   * Get audit trail for a specific entity
   */
  async getEntityTrail(organizationId: string, entityType: string, entityId: string) {
    return this.prisma.auditLog.findMany({
      where: { organizationId, entityType, entityId },
      include: {
        user: { select: { id: true, email: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Get audit statistics for dashboard
   */
  async getStats(organizationId: string, days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const [byAction, bySeverity, byUser, total] = await Promise.all([
      this.prisma.auditLog.groupBy({
        by: ['action'],
        where: { organizationId, createdAt: { gte: startDate } },
        _count: true,
        orderBy: { _count: { action: 'desc' } },
        take: 20,
      }),
      this.prisma.auditLog.groupBy({
        by: ['severity'],
        where: { organizationId, createdAt: { gte: startDate } },
        _count: true,
      }),
      this.prisma.auditLog.groupBy({
        by: ['userId'],
        where: { organizationId, createdAt: { gte: startDate }, userId: { not: null } },
        _count: true,
        orderBy: { _count: { userId: 'desc' } },
        take: 10,
      }),
      this.prisma.auditLog.count({ where: { organizationId, createdAt: { gte: startDate } } }),
    ]);

    // Get user details for top users
    const userIds = byUser.map((u) => u.userId).filter(Boolean) as string[];
    const users = await this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, email: true, firstName: true, lastName: true },
    });

    const userMap = new Map(users.map((u) => [u.id, u]));

    return {
      periodDays: days,
      totalEvents: total,
      byAction: byAction.map((a) => ({ action: a.action, count: a._count })),
      bySeverity: bySeverity.map((s) => ({ severity: s.severity, count: s._count })),
      topUsers: byUser.map((u) => ({
        userId: u.userId,
        count: u._count,
        user: u.userId ? userMap.get(u.userId) : null,
      })),
    };
  }
}