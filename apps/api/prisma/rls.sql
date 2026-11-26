-- ─────────────────────────────────────────────────────────────────────────────
-- Drawlead OS — Row-Level Security policies (Phase 1)
--
-- Model
-- -----
-- Tenant isolation is enforced at two layers:
--   1. Application layer — every query is scoped by accountId / businessId and
--      validated against the caller's memberships (always on).
--   2. Database layer (this file) — Postgres RLS as defence-in-depth.
--
-- RLS only restricts NON-OWNER roles (we do NOT use FORCE). So:
--   • In development, Prisma connects as the table OWNER (`drawlead`) and these
--     policies do not get in the way — the app just runs.
--   • In production, point DATABASE_URL at the non-owner role `drawlead_app`
--     (created by apply-rls.ts). Then every statement is filtered by the GUCs
--     the app sets per-request via PrismaService.withTenant():
--         SET LOCAL app.current_account_id  = '<uuid>';
--         SET LOCAL app.current_business_id = '<uuid>';
--
-- Hardening note (Phase 5): separate privileges so the app role cannot bypass
-- RLS and cannot read other tenants even with a crafted GUC. Documented in
-- docs/security.md.
-- ─────────────────────────────────────────────────────────────────────────────

-- Helper predicates are inlined (Postgres lacks parameterised policy macros).
-- nullif(..., '') guards against empty-string GUCs so ::uuid never errors.

-- ── businesses: visible within the caller's account ─────────────────────────
ALTER TABLE "businesses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "businesses";
CREATE POLICY tenant_isolation ON "businesses"
  USING ("accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid)
  WITH CHECK ("accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid);

-- ── memberships: account-scoped ─────────────────────────────────────────────
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "memberships";
CREATE POLICY tenant_isolation ON "memberships"
  USING ("accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid)
  WITH CHECK ("accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid);

-- ── branches: business-scoped ───────────────────────────────────────────────
ALTER TABLE "branches" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "branches";
CREATE POLICY tenant_isolation ON "branches"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- ── roles: system (global) OR account OR business scope ─────────────────────
ALTER TABLE "roles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "roles";
CREATE POLICY tenant_isolation ON "roles"
  USING (
    ("accountId" IS NULL AND "businessId" IS NULL)
    OR "accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid
    OR "businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid
  )
  WITH CHECK (
    "accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid
    OR "businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid
  );

-- ── audit_logs: account-scoped (platform rows with null account allowed) ────
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "audit_logs";
CREATE POLICY tenant_isolation ON "audit_logs"
  USING (
    "accountId" IS NULL
    OR "accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid
  )
  WITH CHECK (
    "accountId" IS NULL
    OR "accountId" = nullif(current_setting('app.current_account_id', true), '')::uuid
  );

-- ── Sales tables: business-scoped ───────────────────────────────────────────
ALTER TABLE "lead_sources" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "lead_sources";
CREATE POLICY tenant_isolation ON "lead_sources"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "leads" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "leads";
CREATE POLICY tenant_isolation ON "leads"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "customers";
CREATE POLICY tenant_isolation ON "customers"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "activities" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "activities";
CREATE POLICY tenant_isolation ON "activities"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- ── Website tables: business-scoped ─────────────────────────────────────────
ALTER TABLE "sites" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "sites";
CREATE POLICY tenant_isolation ON "sites"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "blog_posts" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "blog_posts";
CREATE POLICY tenant_isolation ON "blog_posts"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "products";
CREATE POLICY tenant_isolation ON "products"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "pages" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "pages";
CREATE POLICY tenant_isolation ON "pages"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);
