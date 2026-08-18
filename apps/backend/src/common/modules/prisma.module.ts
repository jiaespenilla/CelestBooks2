/**
 * Prisma Module with RLS-aware Tenant Context
 * Provides PrismaService with multi-tenant support via PostgreSQL GUC
 */

import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../services/prisma.service';

@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}