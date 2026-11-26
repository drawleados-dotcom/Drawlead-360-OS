# Security & multi-tenant isolation

Phase 1 establishes the isolation model the rest of the platform builds on.

## Identity & sessions

- Passwords are hashed with **bcrypt** (`bcryptjs`, cost 10).
- **Access tokens** are short-lived JWTs (`JWT_ACCESS_TTL`, default 15m),
  validated by `JwtStrategy` and enforced globally via `JwtAuthGuard`
  (opt out per route with `@Public()`).
- **Refresh tokens** are opaque, high-entropy random strings. Only their SHA-256
  hash is stored (`refresh_tokens`), they are **rotated** on every refresh, and
  revoked on logout.

## Authorization

- Access is modelled as **memberships**: a user is a member of an account, and
  optionally scoped to a business and/or a single branch, each with a role.
- Roles carry **permissions** (`<area>.<resource>.<action>`, e.g.
  `platform.member.manage`). `TenantGuard` unions the permissions from every
  membership that applies to the active business; `PermissionsGuard` enforces
  `@RequirePermissions(...)`.
- Platform super-admins (`users.isSuperAdmin`) bypass permission checks.

## Multi-tenant isolation (defence in depth)

### Layer 1 — application scoping

Every query filters by `accountId` / `businessId`, and the active business comes
from the `X-Business-Id` header which is **always** validated against the caller's
memberships before any data is returned.

### Layer 2 — Postgres Row-Level Security

`apps/api/prisma/rls.sql` enables RLS on `businesses`, `branches`, `memberships`,
`roles` and `audit_logs`, keyed on GUCs the app sets per request:

```sql
SET LOCAL app.current_account_id  = '<uuid>';
SET LOCAL app.current_business_id = '<uuid>';
```

`PrismaService.withTenant()` opens a transaction and sets those GUCs. The
provisioning and invite paths set them explicitly so inserts satisfy the policy
`WITH CHECK` clauses.

RLS restricts **non-owner** roles only (we do not `FORCE` it):

- **Development** — Prisma connects as the table owner; policies are transparent
  and the app runs without special handling.
- **Production** — point `DATABASE_URL` at the non-owner role `drawlead_app`
  (created by `pnpm db:rls`). Every statement is then filtered by the GUCs, so a
  missing or mismatched tenant context returns **no rows**.

Run migrations and seeds with the owner connection (`DIRECT_DATABASE_URL`).

## Audit logging

Mutations record an `audit_logs` row (actor, action, entity, IP, user-agent).
Writes never throw into the request path.

## Known hardening tasks (Phase 5)

- Separate privileges so the `drawlead_app` role cannot read other tenants even
  with a crafted GUC, and cannot disable RLS.
- Encrypt integration credentials at rest; add rate limiting and secret rotation.
- Field-level controls for healthcare / financial / employee data.
- Configurable data retention and deletion workflows.
