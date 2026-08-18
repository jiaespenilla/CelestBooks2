/**
 * JWT Refresh Token Strategy
 * Validates refresh tokens for token rotation
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../common/services/prisma.service';

@Injectable()
export class JwtRefreshStrategy extends PassportStrategy(Strategy, 'jwt-refresh') {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromBodyField('refreshToken'),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_REFRESH_SECRET') || 'celestpulse-refresh-secret',
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: any) {
    const { sub: userId, orgId, roleId } = payload;

    if (!userId || !orgId) {
      throw new UnauthorizedException('Invalid refresh token payload');
    }

    // Verify user exists and is active
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, status: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('User not found or inactive');
    }

    // Verify organization access
    const userOrg = await this.prisma.userOrganization.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: orgId,
        },
      },
      select: { id: true, leftAt: true, roleId: true },
    });

    if (!userOrg || userOrg.leftAt) {
      throw new UnauthorizedException('Organization access revoked');
    }

    return {
      userId,
      orgId,
      roleId: userOrg.roleId,
      userOrgId: userOrg.id,
    };
  }
}