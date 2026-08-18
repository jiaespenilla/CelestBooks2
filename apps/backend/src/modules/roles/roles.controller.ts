/**
 * Roles Controller
 * REST endpoints for role and permission management
 */

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';

import { RolesService } from './roles.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentOrg, CurrentUser } from '../../common/decorators/current-user.decorator';

import { CreateRoleDto, UpdateRoleDto, AssignPermissionsDto } from './dto';

@ApiTags('Roles')
@Controller('roles')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth('JWT')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @RequirePermissions('role:read')
  @ApiOperation({ summary: 'List all roles in organization' })
  @ApiResponse({ status: 200, description: 'Roles with permissions and user counts' })
  async findAll(@CurrentOrg('id') organizationId: string) {
    return this.rolesService.findAll(organizationId);
  }

  @Get('permissions')
  @RequirePermissions('role:read')
  @ApiOperation({ summary: 'List all available permissions grouped by category' })
  @ApiResponse({ status: 200, description: 'Permissions grouped by category' })
  async getPermissions() {
    return this.rolesService.getPermissionsByCategory();
  }

  @Get('default')
  @RequirePermissions('role:read')
  @ApiOperation({ summary: 'Get system default roles' })
  @ApiResponse({ status: 200, description: 'Default roles' })
  async getDefaultRoles(@CurrentOrg('id') organizationId: string) {
    return this.rolesService.getDefaultRoles(organizationId);
  }

  @Get(':id')
  @RequirePermissions('role:read')
  @ApiOperation({ summary: 'Get role details with permissions' })
  @ApiResponse({ status: 200, description: 'Role details' })
  @ApiResponse({ status: 404, description: 'Role not found' })
  async findById(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) roleId: string,
  ) {
    return this.rolesService.findById(organizationId, roleId);
  }

  @Post()
  @RequirePermissions('role:create')
  @ApiOperation({ summary: 'Create custom role' })
  @ApiResponse({ status: 201, description: 'Role created' })
  @ApiResponse({ status: 409, description: 'Role name exists' })
  async create(
    @CurrentOrg('id') organizationId: string,
    @Body() dto: CreateRoleDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.rolesService.create(organizationId, dto, userId);
  }

  @Patch(':id')
  @RequirePermissions('role:update')
  @ApiOperation({ summary: 'Update role (not system roles)' })
  @ApiResponse({ status: 200, description: 'Role updated' })
  @ApiResponse({ status: 403, description: 'Cannot modify system roles' })
  async update(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) roleId: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.rolesService.update(organizationId, roleId, dto, userId);
  }

  @Delete(':id')
  @RequirePermissions('role:delete')
  @ApiOperation({ summary: 'Delete custom role (not system roles)' })
  @ApiResponse({ status: 200, description: 'Role deleted' })
  @ApiResponse({ status: 403, description: 'Cannot delete system roles or assigned roles' })
  async delete(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) roleId: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.rolesService.delete(organizationId, roleId, userId);
  }

  @Post(':id/permissions')
  @RequirePermissions('role:update')
  @ApiOperation({ summary: 'Assign/replace permissions for role' })
  @ApiResponse({ status: 200, description: 'Permissions updated' })
  async assignPermissions(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) roleId: string,
    @Body() dto: AssignPermissionsDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.rolesService.assignPermissions(roleId, dto, userId);
  }
}