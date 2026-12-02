import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { AuthUser, RequestWithUser, TenantContext } from './types';

/** Marks a route as not requiring authentication. */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Declares the permission keys required to access a route. */
export const PERMISSIONS_KEY = 'requiredPermissions';
export const RequirePermissions = (...keys: string[]) =>
  SetMetadata(PERMISSIONS_KEY, keys);

/** Restricts a controller/route to businesses with an industry product. */
export const PRODUCT_KEY = 'requiredProduct';
/** The route needs one of these products (any one is enough). */
export const RequireProduct = (...products: string[]) => SetMetadata(PRODUCT_KEY, products);

/** Injects the authenticated user. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => {
    const req = ctx.switchToHttp().getRequest<RequestWithUser>();
    if (!req.user) {
      throw new Error('CurrentUser used on a route without JwtAuthGuard');
    }
    return req.user;
  },
);

/** Injects the resolved tenant context (requires TenantGuard). */
export const Tenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext => {
    const req = ctx.switchToHttp().getRequest<RequestWithUser>();
    if (!req.tenant) {
      throw new Error('Tenant used on a route without TenantGuard');
    }
    return req.tenant;
  },
);
