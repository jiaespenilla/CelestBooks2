/**
 * JWT Access Token Strategy
 * Validates access tokens and extracts user/organization context
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/services/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET') || 'celestpulse-secret-change-in-production',
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: any) {
    // Payload contains: sub (userId), orgId, roleId, iat, exp
    const { sub: userId, orgId, roleId } = payload;

    if (!userId || !orgId) {
      throw new UnauthorizedException('Invalid token payload');
    }

    // Verify user exists and is active
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        status: true,
        mfaEnabled: true,
        firstName: true,
        lastName: true,
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('User not found or inactive');
    }

    // Verify user still has access to the organization
    const userOrg = await this.prisma.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: orgId,
        },
      },
      include: {
        role: true,
        organization: { select: { id: true, name: true, slug: true, status: true } },
      },
    });

    if (!userOrg || userOrg.leftAt) {
      throw new UnauthorizedException('Organization access revoked');
    }

    if (userOrg.organization.status !== 'ACTIVE') {
      throw new UnauthorizedException('Organization is not active');
    }

    // Set tenant context for RLS
    await this.prisma.setTenantContext(orgId);

    // Attach to request for downstream use
    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        mfaEnabled: user.mfaEnabled,
      },
      organization: userOrg.organization,
      role: userOrg.role,
      userOrgId: userOrg.id,
    };
  }
}