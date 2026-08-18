/**
 * Auth Service
 * Handles user authentication, registration, password management, MFA
 */

import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../common/services/prisma.service';
import { MfaService } from './services/mfa.service';
import { TenantContextService } from './services/tenant-context.service';
import { AuditService } from '../audit/audit.service';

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
} from './dto';

import { UserStatus, RoleType } from '@celestpulse/prisma';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly mfaService: MfaService,
    private readonly tenantContext: TenantContextService,
    private readonly auditService: AuditService,
  ) {}

  // ============================================================================
  // REGISTRATION (Company + Owner)
  // ============================================================================

  async register(registerDto: RegisterDto) {
    const { email, password, firstName, lastName, organizationName, organizationSlug, phoneNumber } = registerDto;

    // Check if email already exists
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('Email already registered');
    }

    // Check if organization slug is taken
    const existingOrg = await this.prisma.organization.findUnique({ where: { slug: organizationSlug } });
    if (existingOrg) {
      throw new ConflictException('Organization slug already taken');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create organization and owner - use withTenantContext for proper RLS handling
    const result = await this.prisma.$client.$withTenantContext('system', async (tx) => {
      // Create organization (system-level, no org context needed yet)
      const organization = await tx.organization.create({
        data: {
          name: organizationName,
          slug: organizationSlug,
          primaryEmail: email,
          primaryPhone: phoneNumber,
          status: 'ACTIVE',
        },
      });

      // Create user
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName,
          lastName,
          phoneNumber,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: new Date(), // Auto-verify for registration
        },
      });

      // Get Org Admin role
      const orgAdminRole = await tx.role.findFirst({
        where: { organizationId: organization.id, type: RoleType.ORG_ADMIN },
      });

      if (!orgAdminRole) {
        throw new Error('Org Admin role not found - seed may be missing');
      }

      // Link user to organization
      await tx.userOrganization.create({
        data: {
          userId: user.id,
          organizationId: organization.id,
          roleId: orgAdminRole.id,
          isPrimary: true,
        },
      });

      // Audit log
      await tx.auditLog.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          action: 'organization.create',
          entityType: 'Organization',
          entityId: organization.id,
          newValues: { name: organization.name, slug: organization.slug },
          severity: 'INFO',
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          action: 'user.register',
          entityType: 'User',
          entityId: user.id,
          newValues: { email: user.email, firstName: user.firstName, lastName: user.lastName },
          severity: 'INFO',
        },
      });

      return { organization, user, orgAdminRole };
    });

    // Generate tokens
    const tokens = await this.generateTokens(result.user.id, result.organization.id, result.orgAdminRole?.id);

    this.logger.log(`✅ Registration: ${email} (org: ${organizationSlug})`);

    return {
      user: this.sanitizeUser(result.user),
      organization: result.organization,
      ...tokens,
    };
  }

  // ============================================================================
  // LOGIN
  // ============================================================================

  async login(loginDto: LoginDto, ipAddress?: string, userAgent?: string) {
    const { email, password, mfaCode, organizationId } = loginDto;

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        organizations: {
          where: { leftAt: null },
          include: { role: true },
        },
      },
    });

    if (!user) {
      await this.auditService.log({
        action: 'auth.login.failed',
        entityType: 'User',
        severity: 'WARNING',
        organizationId: organizationId || 'unknown',
        metadata: { email, reason: 'user_not_found', ipAddress, userAgent },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check account status
    if (user.status !== UserStatus.ACTIVE) {
      await this.auditService.log({
        action: 'auth.login.failed',
        entityType: 'User',
        userId: user.id,
        organizationId: organizationId || 'unknown',
        severity: 'WARNING',
        metadata: { email, reason: 'account_inactive', status: user.status, ipAddress, userAgent },
      });
      throw new UnauthorizedException('Account is not active');
    }

    // Verify password
    const isValid = await bcrypt.compare(password, user.passwordHash);
    if (!isValid) {
      // Increment failed attempts
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: { increment: 1 },
          lockedUntil: user.failedLoginAttempts >= 4 ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });

      await this.auditService.log({
        action: 'auth.login.failed',
        entityType: 'User',
        userId: user.id,
        organizationId: organizationId || 'unknown',
        severity: 'WARNING',
        metadata: { email, reason: 'invalid_password', ipAddress, userAgent },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check lockout
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account temporarily locked. Try again later.');
    }

    // Determine organization
    let targetOrgId = organizationId;
    if (!targetOrgId) {
      const primaryOrg = user.organizations.find((uo) => uo.isPrimary);
      targetOrgId = primaryOrg?.organizationId;
    }

    if (!targetOrgId) {
      throw new BadRequestException('User is not a member of any organization');
    }

    // Verify user belongs to the organization
    const userOrg = user.organizations.find((uo) => uo.organizationId === targetOrgId);
    if (!userOrg) {
      throw new UnauthorizedException('Access denied to this organization');
    }

    // Set tenant context early for any writes during login
    await this.tenantContext.setTenantContext(targetOrgId);

    // Check MFA if enabled
    if (user.mfaEnabled) {
      if (!mfaCode) {
        throw new UnauthorizedException('MFA code required');
      }
      const isValidMfa = await this.mfaService.verifyToken(user.mfaSecret!, mfaCode);
      if (!isValidMfa) {
        await this.auditService.log({
          action: 'auth.login.mfa_failed',
          entityType: 'User',
          userId: user.id,
          organizationId: targetOrgId,
          severity: 'WARNING',
          metadata: { email, ipAddress, userAgent },
        });
        throw new UnauthorizedException('Invalid MFA code');
      }
    }

    // Reset failed attempts on successful login
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    // Generate tokens
    const tokens = await this.generateTokens(user.id, targetOrgId, userOrg.roleId ?? undefined);

    await this.auditService.log({
      action: 'auth.login.success',
      entityType: 'User',
      userId: user.id,
      organizationId: targetOrgId,
      severity: 'INFO',
      metadata: { ipAddress, userAgent },
    });

    this.logger.log(`✅ Login: ${email} (org: ${targetOrgId})`);

    return {
      user: this.sanitizeUser(user),
      organizationId: targetOrgId,
      role: userOrg.role,
      ...tokens,
    };
  }

  // ============================================================================
  // TOKEN MANAGEMENT
  // ============================================================================

  async refreshTokens(refreshTokenDto: RefreshTokenDto) {
    const { refreshToken } = refreshTokenDto;

    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'celestpulse-refresh-secret',
      });

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          organizations: {
            where: { organizationId: payload.orgId, leftAt: null },
            include: { role: true },
          },
        },
      });

      if (!user || user.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const userOrg = user.organizations[0];
      if (!userOrg) {
        throw new UnauthorizedException('Organization access revoked');
      }

      const tokens = await this.generateTokens(user.id, payload.orgId, userOrg.roleId ?? undefined);

      await this.auditService.log({
        action: 'auth.token.refresh',
        entityType: 'User',
        userId: user.id,
        organizationId: payload.orgId,
        severity: 'INFO',
      });

      return tokens;
    } catch (error) {
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async generateTokens(userId: string, organizationId: string | null, roleId?: string | null) {
    const payload = { sub: userId, orgId: organizationId, roleId };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, {
      secret: process.env.JWT_REFRESH_SECRET || 'celestpulse-refresh-secret',
      expiresIn: process.env.JWT_REFRESH_EXPIRY || '7d',
    });

    return { accessToken, refreshToken };
  }

  // ============================================================================
  // PASSWORD MANAGEMENT
  // ============================================================================

  async changePassword(userId: string, changePasswordDto: ChangePasswordDto) {
    const { currentPassword, newPassword } = changePasswordDto;

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isValid) throw new UnauthorizedException('Current password is incorrect');

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await this.auditService.log({
      action: 'auth.password.change',
      entityType: 'User',
      userId,
      severity: 'INFO',
    });

    return { message: 'Password changed successfully' };
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const { email } = forgotPasswordDto;

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Don't reveal if email exists
      return { message: 'If the email exists, a reset link will be sent' };
    }

    // In production, generate secure reset token and send email
    // For now, log the request
    await this.auditService.log({
      action: 'auth.password.forgot',
      entityType: 'User',
      userId: user.id,
      severity: 'INFO',
      metadata: { email },
    });

    return { message: 'If the email exists, a reset link will be sent' };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const { token, newPassword } = resetPasswordDto;

    // In production, verify reset token from database
    // For now, placeholder
    throw new BadRequestException('Password reset not implemented - requires email service');
  }

  // ============================================================================
  // MFA
  // ============================================================================

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organizations: { where: { leftAt: null }, take: 1 } },
    });
    if (!user) throw new NotFoundException('User not found');

    const { secret, qrCodeUrl } = this.mfaService.generateSecret(user.email);

    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecret: secret },
    });

    await this.auditService.log({
      action: 'auth.mfa.setup',
      entityType: 'User',
      userId,
      organizationId: user.organizations[0]?.organizationId,
      severity: 'INFO',
    });

    return { secret, qrCodeUrl };
  }

  async verifyMfa(userId: string, verifyMfaDto: VerifyMfaDto) {
    const { code } = verifyMfaDto;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organizations: { where: { leftAt: null }, take: 1 } },
    });
    if (!user || !user.mfaSecret) throw new NotFoundException('MFA not set up');

    const isValid = await this.mfaService.verifyToken(user.mfaSecret, code);
    if (!isValid) throw new UnauthorizedException('Invalid MFA code');

    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });

    await this.auditService.log({
      action: 'auth.mfa.enable',
      entityType: 'User',
      userId,
      organizationId: user.organizations[0]?.organizationId,
      severity: 'INFO',
    });

    return { message: 'MFA enabled successfully' };
  }

  async disableMfa(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { organizations: { where: { leftAt: null }, take: 1 } },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: false, mfaSecret: null },
    });

    await this.auditService.log({
      action: 'auth.mfa.disable',
      entityType: 'User',
      userId,
      organizationId: user?.organizations[0]?.organizationId,
      severity: 'WARNING',
    });

    return { message: 'MFA disabled' };
  }

  // ============================================================================
  // EMAIL VERIFICATION
  // ============================================================================

  async verifyEmail(verifyEmailDto: VerifyEmailDto) {
    const { token } = verifyEmailDto;

    // In production, verify token from database
    // Placeholder
    throw new BadRequestException('Email verification not implemented - requires email service');
  }

  async resendVerificationEmail(email: string) {
    // Placeholder
    return { message: 'Verification email sent' };
  }

  // ============================================================================
  // UTILITIES
  // ============================================================================

  private sanitizeUser(user: any) {
    const { passwordHash, mfaSecret, failedLoginAttempts, lockedUntil, ...safe } = user;
    return safe;
  }

  async validateUser(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, status: true, mfaEnabled: true },
    });
  }
}