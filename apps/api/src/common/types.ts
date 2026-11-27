import { Request } from 'express';

/** Identity extracted from a validated access token. */
export interface AuthUser {
  id: string;
  email: string;
  isSuperAdmin: boolean;
}

/** Resolved tenant context for the active business (set by TenantGuard). */
export interface TenantContext {
  accountId: string;
  businessId: string;
  branchId: string | null;
  /** Effective permission keys the user holds in this business. */
  permissions: Set<string>;
  /** null => all branches; otherwise the branches this user is scoped to. */
  allowedBranchIds: string[] | null;
  /** Industry products active for the business (e.g. ["health"]). */
  products: string[];
}

export interface RequestWithUser extends Request {
  user?: AuthUser;
  tenant?: TenantContext;
}

/** Request metadata captured for audit logging. */
export interface RequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

/** Extracts audit metadata from an Express request. */
export function requestMeta(req: RequestWithUser): RequestMeta {
  const ua = req.headers['user-agent'];
  return {
    ip: req.ip ?? null,
    userAgent: (Array.isArray(ua) ? ua[0] : ua) ?? null,
  };
}
