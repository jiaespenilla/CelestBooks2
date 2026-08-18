/**
 * Organizations Service
 * Handles organization profile and settings management
 */

import { Injectable, NotFoundException, ForbiddenException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';
import { AuditService } from '../audit/audit.service';

import { UpdateOrganizationDto, UpdateOrganizationSettingsDto } from './dto';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async findById(organizationId: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!organization) {
      throw new NotFoundException('Organization not found');
    }

    return organization;
  }

  async findBySlug(slug: string) {
    return this.prisma.organization.findUnique({ where: { slug } });
  }

  async getProfile(organizationId: string) {
    return this.findById(organizationId);
  }

  async updateProfile(organizationId: string, dto: UpdateOrganizationDto, userId: string) {
    const organization = await this.findById(organizationId);

    // Check slug uniqueness if changing
    if (dto.slug && dto.slug !== organization.slug) {
      const existing = await this.prisma.organization.findUnique({ where: { slug: dto.slug } });
      if (existing) {
        throw new ConflictException('Organization slug already taken');
      }
    }

    const updated = await this.prisma.organization.update({
      where: { id: organizationId },
      data: dto,
    });

    await this.auditService.log({
      action: 'organization.update',
      entityType: 'Organization',
      entityId: organizationId,
      userId,
      organizationId,
      oldValues: organization,
      newValues: updated,
      severity: 'INFO',
    });

    return updated;
  }

  async getSettings(organizationId: string) {
    const settings = await this.prisma.organizationSetting.findMany({
      where: { organizationId },
      orderBy: { category: 'asc' },
    });

    // Group by category
    return settings.reduce((acc, setting) => {
      if (!acc[setting.category]) acc[setting.category] = {};
      acc[setting.category][setting.key] = setting.value;
      return acc;
    }, {} as Record<string, Record<string, any>>);
  }

  async updateSettings(organizationId: string, dto: UpdateOrganizationSettingsDto, userId: string) {
    await this.findById(organizationId); // Verify exists

    const results = [];

    for (const [key, value] of Object.entries(dto.settings)) {
      const [category, settingKey] = key.split('.');

      const existing = await this.prisma.organizationSetting.findUnique({
        where: { organizationId_key: { organizationId, key: settingKey } },
      });

      let updated;
      if (existing) {
        updated = await this.prisma.organizationSetting.update({
          where: { id: existing.id },
          data: { value, updatedAt: new Date() },
        });
      } else {
        updated = await this.prisma.organizationSetting.create({
          data: { organizationId, key: settingKey, value, category },
        });
      }

      results.push(updated);

      await this.auditService.log({
        action: 'organization.settings.update',
        entityType: 'OrganizationSetting',
        entityId: updated.id,
        userId,
        organizationId,
        newValues: { key: settingKey, value, category },
        severity: 'INFO',
      });
    }

    return this.getSettings(organizationId);
  }

  async getPublicInfo(organizationId: string) {
    const organization = await this.findById(organizationId);

    // Return only public-facing info
    return {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      primaryEmail: organization.primaryEmail,
      primaryPhone: organization.primaryPhone,
      address: organization.address,
      city: organization.city,
      province: organization.province,
      country: organization.country,
      timezone: organization.timezone,
      currency: organization.currency,
      logoUrl: organization.logoUrl,
    };
  }
}