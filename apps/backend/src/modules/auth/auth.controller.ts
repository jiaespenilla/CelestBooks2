/**
 * Auth Controller
 * REST endpoints for authentication and authorization
 */

import {
  Controller,
  Post,
  Body,
  Get,
  UseGuards,
  Request,
  Ip,
  Headers,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiHeader } from '@nestjs/swagger';

import { AuthService } from './auth.service';
import { TenantContextService } from './services/tenant-context.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, CurrentOrg } from '../../common/decorators/current-user.decorator';

import {
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  VerifyEmailDto,
  SetupMfaDto,
  VerifyMfaDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
  SwitchOrganizationDto,
} from './dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tenantContext: TenantContextService,
  ) {}

  // ============================================================================
  // REGISTRATION
  // ============================================================================

  @Post('register')
  @ApiOperation({ summary: 'Register new company and owner account' })
  @ApiResponse({ status: 201, description: 'Registration successful' })
  @ApiResponse({ status: 409, description: 'Email or slug already exists' })
  async register(@Body() dto: RegisterDto, @Ip() ip: string, @Headers('user-agent') ua: string) {
    return this.authService.register(dto);
  }

  // ============================================================================
  // LOGIN / LOGOUT
  // ============================================================================

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'User login with optional MFA' })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Invalid credentials or MFA required' })
  async login(
    @Body() dto: LoginDto,
    @Ip() ip: string,
    @Headers('user-agent') ua: string,
  ) {
    return this.authService.login(dto, ip, ua);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'User logout (client-side token invalidation)' })
  @ApiResponse({ status: 200, description: 'Logged out' })
  async logout(@CurrentUser() user: any, @CurrentOrg() orgId: string) {
    await this.tenantContext.clearTenantContext();
    return { message: 'Logged out successfully' };
  }

  // ============================================================================
  // TOKEN MANAGEMENT
  // ============================================================================

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh access token using refresh token' })
  @ApiResponse({ status: 200, description: 'Tokens refreshed' })
  @ApiResponse({ status: 401, description: 'Invalid refresh token' })
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshTokens(dto);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiResponse({ status: 200, description: 'User profile' })
  async me(@CurrentUser() user: any) {
    return user;
  }

  // ============================================================================
  // ORGANIZATION SWITCHING
  // ============================================================================

  @Post('switch-organization')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Switch active organization context' })
  @ApiResponse({ status: 200, description: 'Organization switched' })
  @ApiResponse({ status: 403, description: 'Not a member of organization' })
  async switchOrganization(@Body() dto: SwitchOrganizationDto, @CurrentUser() user: any) {
    // Verify user belongs to the organization
    const userOrg = await this.authService['prisma'].userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId: user.id,
          organizationId: dto.organizationId,
        },
      },
      include: { role: true, organization: true },
    });

    if (!userOrg || userOrg.leftAt) {
      throw new Error('Not a member of this organization');
    }

    // Set new tenant context
    await this.tenantContext.setTenantContext(dto.organizationId);

    // Generate new tokens with new org context
    const tokens = await this.authService.generateTokens(user.id, dto.organizationId, userOrg.roleId ?? undefined);

    return {
      organization: userOrg.organization,
      role: userOrg.role,
      ...tokens,
    };
  }

  @Get('organizations')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'List user organizations' })
  @ApiResponse({ status: 200, description: 'User organizations' })
  async getUserOrganizations(@CurrentUser() user: any) {
    const userOrgs = await this.authService['prisma'].userOrganization.findMany({
      where: { userId: user.id, leftAt: null },
      include: { role: true, organization: true },
    });

    return userOrgs.map((uo) => ({
      organization: uo.organization,
      role: uo.role,
      isPrimary: uo.isPrimary,
    }));
  }

  // ============================================================================
  // PASSWORD MANAGEMENT
  // ============================================================================

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Change password (requires current password)' })
  @ApiResponse({ status: 200, description: 'Password changed' })
  @ApiResponse({ status: 401, description: 'Current password incorrect' })
  async changePassword(@CurrentUser() user: any, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(user.id, dto);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset email' })
  @ApiResponse({ status: 200, description: 'Reset email sent if account exists' })
  async forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password with token from email' })
  @ApiResponse({ status: 200, description: 'Password reset' })
  @ApiResponse({ status: 400, description: 'Invalid or expired token' })
  async resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  // ============================================================================
  // MFA
  // ============================================================================

  @Post('mfa/setup')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Setup MFA - returns secret and QR code' })
  @ApiResponse({ status: 200, description: 'MFA secret generated' })
  async setupMfa(@CurrentUser() user: any) {
    return this.authService.setupMfa(user.id);
  }

  @Post('mfa/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Verify MFA code and enable MFA' })
  @ApiResponse({ status: 200, description: 'MFA enabled' })
  @ApiResponse({ status: 401, description: 'Invalid MFA code' })
  async verifyMfa(@CurrentUser() user: any, @Body() dto: VerifyMfaDto) {
    return this.authService.verifyMfa(user.id, dto);
  }

  @Post('mfa/disable')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Disable MFA' })
  @ApiResponse({ status: 200, description: 'MFA disabled' })
  async disableMfa(@CurrentUser() user: any) {
    return this.authService.disableMfa(user.id);
  }

  // ============================================================================
  // EMAIL VERIFICATION
  // ============================================================================

  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email with token' })
  @ApiResponse({ status: 200, description: 'Email verified' })
  async verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('JWT')
  @ApiOperation({ summary: 'Resend verification email' })
  @ApiResponse({ status: 200, description: 'Verification email sent' })
  async resendVerification(@CurrentUser() user: any) {
    return this.authService.resendVerificationEmail(user.email);
  }
}