/**
 * Organizations Controller
 * REST endpoints for organization management
 */

import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { OrganizationsService } from './organizations.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, CurrentOrg } from '../../common/decorators/current-user.decorator';

import { UpdateOrganizationDto, UpdateOrganizationSettingsDto } from './dto';

@ApiTags('Organizations')
@Controller('organizations')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth('JWT')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Get('me')
  @RequirePermissions('org:read')
  @ApiOperation({ summary: 'Get current organization profile' })
  @ApiResponse({ status: 200, description: 'Organization profile' })
  async getMyOrganization(@CurrentOrg('id') organizationId: string) {
    return this.organizationsService.getProfile(organizationId);
  }

  @Patch('me')
  @RequirePermissions('org:update')
  @ApiOperation({ summary: 'Update current organization profile' })
  @ApiResponse({ status: 200, description: 'Updated organization' })
  @ApiResponse({ status: 409, description: 'Slug already taken' })
  async updateMyOrganization(
    @CurrentOrg('id') organizationId: string,
    @Body() dto: UpdateOrganizationDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.updateProfile(organizationId, dto, userId);
  }

  @Get('me/settings')
  @RequirePermissions('org:read')
  @ApiOperation({ summary: 'Get current organization settings' })
  @ApiResponse({ status: 200, description: 'Organization settings grouped by category' })
  async getMySettings(@CurrentOrg('id') organizationId: string) {
    return this.organizationsService.getSettings(organizationId);
  }

  @Patch('me/settings')
  @RequirePermissions('org:update')
  @ApiOperation({ summary: 'Update current organization settings' })
  @ApiResponse({ status: 200, description: 'Updated settings' })
  async updateMySettings(
    @CurrentOrg('id') organizationId: string,
    @Body() dto: UpdateOrganizationSettingsDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.organizationsService.updateSettings(organizationId, dto, userId);
  }

  @Get('me/public')
  @ApiOperation({ summary: 'Get public organization info (no auth required for some fields)' })
  @ApiResponse({ status: 200, description: 'Public organization info' })
  async getPublicInfo(@CurrentOrg('id') organizationId: string) {
    return this.organizationsService.getPublicInfo(organizationId);
  }
}