/**
 * Roles Decorator
 * Attaches required roles to route handlers (legacy - prefer RequirePermissions)
 */

import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);