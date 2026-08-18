/**
 * Current User & Organization Decorators
 * Extracts authenticated user and organization from request
 */

import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export const CurrentUser = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user?.user;

    if (data) {
      return user?.[data];
    }
    return user;
  },
);

export const CurrentOrg = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const org = request.user?.organization;

    if (data) {
      return org?.[data];
    }
    return org;
  },
);

export const CurrentRole = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const role = request.user?.role;

    if (data) {
      return role?.[data];
    }
    return role;
  },
);

export const CurrentUserOrg = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const userOrg = request.user; // Contains user, organization, role, userOrgId

    if (data) {
      return userOrg?.[data];
    }
    return userOrg;
  },
);

export const RequestId = createParamDecorator(
  (data: string | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    return request.headers['x-request-id'] || request.id;
  },
);