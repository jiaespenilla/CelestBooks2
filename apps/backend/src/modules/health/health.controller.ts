/**
 * Health Controller
 * Health check endpoints
 */

import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Full health check' })
  @ApiResponse({ status: 200, description: 'Health status' })
  async check() {
    return this.healthService.check();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe (k8s)' })
  @ApiResponse({ status: 200, description: 'Ready status' })
  @ApiResponse({ status: 503, description: 'Not ready' })
  async readiness() {
    const result = await this.healthService.readiness();
    if (!result.ready) {
      // In a real app, you'd throw a specific exception for 503
      return { ...result, statusCode: 503 };
    }
    return result;
  }

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe (k8s)' })
  @ApiResponse({ status: 200, description: 'Alive status' })
  async liveness() {
    return this.healthService.liveness();
  }
}