import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccessService } from '../rbac/access.service';
import { PERMISSIONS_KEY, PRODUCT_KEY } from './decorators';
import { RequestWithUser } from './types';

/**
 * Resolves the active business from the `X-Business-Id` header (or
 * `?businessId=`), verifies the user's access, and attaches req.tenant.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly access: AccessService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequestWithUser>();
    if (!req.user) {
      throw new UnauthorizedException();
    }

    const headerBusiness = req.headers['x-business-id'];
    const businessId =
      (Array.isArray(headerBusiness) ? headerBusiness[0] : headerBusiness) ||
      (req.query?.businessId as string | undefined);
    if (!businessId) {
      throw new BadRequestException(
        'Active business is required (set the X-Business-Id header).',
      );
    }

    const headerBranch = req.headers['x-branch-id'];
    const branchId =
      (Array.isArray(headerBranch) ? headerBranch[0] : headerBranch) || null;

    req.tenant = await this.access.resolveContext(req.user, businessId, branchId);
    return true;
  }
}

/** Enforces @RequirePermissions(...) against the resolved tenant context. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Product gate applies to everyone, super-admins included: a Health OS
    // route never runs against a business that doesn't have Health OS.
    const products = this.reflector.getAllAndOverride<string | string[] | undefined>(PRODUCT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const needed = products === undefined ? [] : Array.isArray(products) ? products : [products];
    if (needed.length) {
      const tenant = context.switchToHttp().getRequest<RequestWithUser>().tenant;
      if (!needed.some((p) => tenant?.products.includes(p))) {
        throw new ForbiddenException(`This feature requires the ${needed.join(' or ')} product for this business`);
      }
    }

    const required =
      this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? [];
    if (required.length === 0) {
      return true;
    }

    const req = context.switchToHttp().getRequest<RequestWithUser>();
    if (req.user?.isSuperAdmin) {
      return true;
    }

    const tenant = req.tenant;
    if (!tenant) {
      throw new ForbiddenException('No tenant context (TenantGuard must run first).');
    }

    const missing = required.filter((key) => !tenant.permissions.has(key));
    if (missing.length > 0) {
      throw new ForbiddenException(`Missing permission(s): ${missing.join(', ')}`);
    }
    return true;
  }
}
