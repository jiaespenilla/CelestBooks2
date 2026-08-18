/**
 * Health Service
 * System health checks
 */

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/services/prisma.service';

@Injectable()
export class HealthService {
  constructor(private readonly prisma: PrismaService) {}

  async check() {
    const dbHealthy = await this.prisma.healthCheck();

    return {
      status: dbHealthy ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      checks: {
        database: dbHealthy ? 'up' : 'down',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        nodeVersion: process.version,
      },
    };
  }

  async readiness() {
    const dbHealthy = await this.prisma.healthCheck();

    return {
      ready: dbHealthy,
      timestamp: new Date().toISOString(),
    };
  }

  async liveness() {
    return {
      alive: true,
      timestamp: new Date().toISOString(),
    };
  }
}