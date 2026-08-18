/**
 * Users Controller
 * REST endpoints for user management within organization
 */

import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';

import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, CurrentOrg } from '../../common/decorators/current-user.decorator';

import { CreateUserDto, UpdateUserDto, UpdateUserStatusDto, AssignRoleDto } from './dto';

@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth('JWT')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'List users in organization' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'john' })
  @ApiQuery({ name: 'status', required: false, example: 'ACTIVE' })
  @ApiResponse({ status: 200, description: 'Paginated user list' })
  async findAll(
    @CurrentOrg('id') organizationId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.usersService.findAll(organizationId, { page, limit, search, status });
  }

  @Get(':id')
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'Get user details' })
  @ApiResponse({ status: 200, description: 'User details with role' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async findById(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) userId: string,
  ) {
    return this.usersService.findById(organizationId, userId);
  }

  @Post()
  @RequirePermissions('user:create')
  @ApiOperation({ summary: 'Create new user in organization' })
  @ApiResponse({ status: 201, description: 'User created' })
  @ApiResponse({ status: 409, description: 'Email already exists' })
  async create(
    @CurrentOrg('id') organizationId: string,
    @Body() dto: CreateUserDto,
    @CurrentUser('id') userId: string,
  ) {
    return this.usersService.create(organizationId, dto, userId);
  }

  @Patch(':id')
  @RequirePermissions('user:update')
  @ApiOperation({ summary: 'Update user profile' })
  @ApiResponse({ status: 200, description: 'User updated' })
  async update(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser('id') updatedBy: string,
  ) {
    return this.usersService.update(organizationId, userId, dto, updatedBy);
  }

  @Patch(':id/status')
  @RequirePermissions('user:update')
  @ApiOperation({ summary: 'Update user status (activate/suspend)' })
  @ApiResponse({ status: 200, description: 'Status updated' })
  async updateStatus(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser('id') updatedBy: string,
  ) {
    return this.usersService.updateStatus(organizationId, userId, dto, updatedBy);
  }

  @Patch(':id/role')
  @RequirePermissions('user:update')
  @ApiOperation({ summary: 'Assign role to user' })
  @ApiResponse({ status: 200, description: 'Role assigned' })
  async assignRole(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) userId: string,
    @Body() dto: AssignRoleDto,
    @CurrentUser('id') updatedBy: string,
  ) {
    return this.usersService.assignRole(organizationId, userId, dto, updatedBy);
  }

  @Delete(':id')
  @RequirePermissions('user:delete')
  @ApiOperation({ summary: 'Remove user from organization' })
  @ApiResponse({ status: 200, description: 'User removed' })
  @ApiResponse({ status: 403, description: 'Cannot remove last admin' })
  async removeFromOrganization(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) userId: string,
    @CurrentUser('id') removedBy: string,
  ) {
    return this.usersService.removeFromOrganization(organizationId, userId, removedBy);
  }

  @Get(':id/permissions')
  @RequirePermissions('user:read')
  @ApiOperation({ summary: 'Get user effective permissions' })
  @ApiResponse({ status: 200, description: 'List of permission codes' })
  async getPermissions(
    @CurrentOrg('id') organizationId: string,
    @Param('id', ParseUUIDPipe) userId: string,
  ) {
    return this.usersService.getUserPermissions(organizationId, userId);
  }
}