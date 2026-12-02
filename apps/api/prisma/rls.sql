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

-- ── Department tables (Operations, HR, Finance, Marketing): business-scoped ──

ALTER TABLE "projects" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "projects";
CREATE POLICY tenant_isolation ON "projects"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "milestones" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "milestones";
CREATE POLICY tenant_isolation ON "milestones"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tasks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tasks";
CREATE POLICY tenant_isolation ON "tasks"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "inventory_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "inventory_items";
CREATE POLICY tenant_isolation ON "inventory_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "stock_movements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "stock_movements";
CREATE POLICY tenant_isolation ON "stock_movements"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "employees" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "employees";
CREATE POLICY tenant_isolation ON "employees"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "attendance" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "attendance";
CREATE POLICY tenant_isolation ON "attendance"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "time_entries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "time_entries";
CREATE POLICY tenant_isolation ON "time_entries"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "purchase_orders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "purchase_orders";
CREATE POLICY tenant_isolation ON "purchase_orders"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "purchase_order_lines" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "purchase_order_lines";
CREATE POLICY tenant_isolation ON "purchase_order_lines"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "qc_inspections" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "qc_inspections";
CREATE POLICY tenant_isolation ON "qc_inspections"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "budget_lines" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "budget_lines";
CREATE POLICY tenant_isolation ON "budget_lines"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "expenses";
CREATE POLICY tenant_isolation ON "expenses"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "invoices";
CREATE POLICY tenant_isolation ON "invoices"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "payments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "payments";
CREATE POLICY tenant_isolation ON "payments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "campaigns";
CREATE POLICY tenant_isolation ON "campaigns"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- ── Health OS tables: business-scoped (patient data never crosses tenants) ──

ALTER TABLE "patients" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "patients";
CREATE POLICY tenant_isolation ON "patients"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "patient_consents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "patient_consents";
CREATE POLICY tenant_isolation ON "patient_consents"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "doctors" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "doctors";
CREATE POLICY tenant_isolation ON "doctors"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "appointments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "appointments";
CREATE POLICY tenant_isolation ON "appointments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "encounters" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "encounters";
CREATE POLICY tenant_isolation ON "encounters"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "vital_signs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vital_signs";
CREATE POLICY tenant_isolation ON "vital_signs"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "prescriptions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "prescriptions";
CREATE POLICY tenant_isolation ON "prescriptions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "lab_tests" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "lab_tests";
CREATE POLICY tenant_isolation ON "lab_tests"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "lab_orders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "lab_orders";
CREATE POLICY tenant_isolation ON "lab_orders"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "lab_order_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "lab_order_items";
CREATE POLICY tenant_isolation ON "lab_order_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "medicines" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "medicines";
CREATE POLICY tenant_isolation ON "medicines"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "medicine_batches" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "medicine_batches";
CREATE POLICY tenant_isolation ON "medicine_batches"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "dispenses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "dispenses";
CREATE POLICY tenant_isolation ON "dispenses"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "wards" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "wards";
CREATE POLICY tenant_isolation ON "wards"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "beds" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "beds";
CREATE POLICY tenant_isolation ON "beds"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "admissions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "admissions";
CREATE POLICY tenant_isolation ON "admissions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "notifications";
CREATE POLICY tenant_isolation ON "notifications"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Real Estate OS

ALTER TABLE "agents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "agents";
CREATE POLICY tenant_isolation ON "agents"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "properties" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "properties";
CREATE POLICY tenant_isolation ON "properties"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "site_visits" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "site_visits";
CREATE POLICY tenant_isolation ON "site_visits"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "deals" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "deals";
CREATE POLICY tenant_isolation ON "deals"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "deal_installments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "deal_installments";
CREATE POLICY tenant_isolation ON "deal_installments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "commissions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "commissions";
CREATE POLICY tenant_isolation ON "commissions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "estate_files" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "estate_files";
CREATE POLICY tenant_isolation ON "estate_files"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Advertising & Marketing OS

ALTER TABLE "agency_members" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "agency_members";
CREATE POLICY tenant_isolation ON "agency_members"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "agency_clients" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "agency_clients";
CREATE POLICY tenant_isolation ON "agency_clients"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "client_interactions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "client_interactions";
CREATE POLICY tenant_isolation ON "client_interactions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "ad_campaigns" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ad_campaigns";
CREATE POLICY tenant_isolation ON "ad_campaigns"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "ad_campaign_members" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ad_campaign_members";
CREATE POLICY tenant_isolation ON "ad_campaign_members"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "campaign_metrics" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "campaign_metrics";
CREATE POLICY tenant_isolation ON "campaign_metrics"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "social_accounts" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "social_accounts";
CREATE POLICY tenant_isolation ON "social_accounts"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "social_posts" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "social_posts";
CREATE POLICY tenant_isolation ON "social_posts"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "creative_assets" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "creative_assets";
CREATE POLICY tenant_isolation ON "creative_assets"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "creative_files" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "creative_files";
CREATE POLICY tenant_isolation ON "creative_files"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "creative_reviews" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "creative_reviews";
CREATE POLICY tenant_isolation ON "creative_reviews"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Agriculture OS

ALTER TABLE "farms" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "farms";
CREATE POLICY tenant_isolation ON "farms"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "farm_fields" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "farm_fields";
CREATE POLICY tenant_isolation ON "farm_fields"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "crop_seasons" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "crop_seasons";
CREATE POLICY tenant_isolation ON "crop_seasons"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "farm_activities" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "farm_activities";
CREATE POLICY tenant_isolation ON "farm_activities"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "harvests" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "harvests";
CREATE POLICY tenant_isolation ON "harvests"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "produce_sales" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "produce_sales";
CREATE POLICY tenant_isolation ON "produce_sales"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- ── Transport & Shipping OS ─────────────────────────────────────────────────

ALTER TABLE "transport_hubs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "transport_hubs";
CREATE POLICY tenant_isolation ON "transport_hubs"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "vehicles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vehicles";
CREATE POLICY tenant_isolation ON "vehicles"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "drivers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "drivers";
CREATE POLICY tenant_isolation ON "drivers"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "shipments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "shipments";
CREATE POLICY tenant_isolation ON "shipments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "shipment_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "shipment_events";
CREATE POLICY tenant_isolation ON "shipment_events"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "transport_routes" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "transport_routes";
CREATE POLICY tenant_isolation ON "transport_routes"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "trips" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "trips";
CREATE POLICY tenant_isolation ON "trips"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "trip_stops" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "trip_stops";
CREATE POLICY tenant_isolation ON "trip_stops"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "vehicle_locations" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vehicle_locations";
CREATE POLICY tenant_isolation ON "vehicle_locations"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "vehicle_expenses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vehicle_expenses";
CREATE POLICY tenant_isolation ON "vehicle_expenses"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "vehicle_maintenance" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vehicle_maintenance";
CREATE POLICY tenant_isolation ON "vehicle_maintenance"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "driver_payments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "driver_payments";
CREATE POLICY tenant_isolation ON "driver_payments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "warehouse_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "warehouse_items";
CREATE POLICY tenant_isolation ON "warehouse_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "warehouse_movements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "warehouse_movements";
CREATE POLICY tenant_isolation ON "warehouse_movements"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "freight_bookings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "freight_bookings";
CREATE POLICY tenant_isolation ON "freight_bookings"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "freight_containers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "freight_containers";
CREATE POLICY tenant_isolation ON "freight_containers"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "freight_milestones" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "freight_milestones";
CREATE POLICY tenant_isolation ON "freight_milestones"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "transport_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "transport_documents";
CREATE POLICY tenant_isolation ON "transport_documents"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "transport_enquiries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "transport_enquiries";
CREATE POLICY tenant_isolation ON "transport_enquiries"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- ── Retail OS ───────────────────────────────────────────────────────────────
-- retail_wa_webhook_events is the raw inbox from Meta (business unknown until the
-- phone number id is resolved), so it has no tenant policy.

ALTER TABLE "retail_locations" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_locations";
CREATE POLICY tenant_isolation ON "retail_locations"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_categories" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_categories";
CREATE POLICY tenant_isolation ON "retail_categories"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_brands" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_brands";
CREATE POLICY tenant_isolation ON "retail_brands"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_products" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_products";
CREATE POLICY tenant_isolation ON "retail_products"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_variants" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_variants";
CREATE POLICY tenant_isolation ON "retail_variants"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_product_images" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_product_images";
CREATE POLICY tenant_isolation ON "retail_product_images"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_stock" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_stock";
CREATE POLICY tenant_isolation ON "retail_stock"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_batches" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_batches";
CREATE POLICY tenant_isolation ON "retail_batches"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_serials" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_serials";
CREATE POLICY tenant_isolation ON "retail_serials"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_stock_movements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_stock_movements";
CREATE POLICY tenant_isolation ON "retail_stock_movements"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_stock_transfers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_stock_transfers";
CREATE POLICY tenant_isolation ON "retail_stock_transfers"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_stock_transfer_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_stock_transfer_items";
CREATE POLICY tenant_isolation ON "retail_stock_transfer_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_customers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_customers";
CREATE POLICY tenant_isolation ON "retail_customers"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_customer_addresses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_customer_addresses";
CREATE POLICY tenant_isolation ON "retail_customer_addresses"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_loyalty_entries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_loyalty_entries";
CREATE POLICY tenant_isolation ON "retail_loyalty_entries"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_feedback" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_feedback";
CREATE POLICY tenant_isolation ON "retail_feedback"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_suppliers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_suppliers";
CREATE POLICY tenant_isolation ON "retail_suppliers"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_purchase_orders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_purchase_orders";
CREATE POLICY tenant_isolation ON "retail_purchase_orders"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_purchase_order_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_purchase_order_items";
CREATE POLICY tenant_isolation ON "retail_purchase_order_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_goods_receipts" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_goods_receipts";
CREATE POLICY tenant_isolation ON "retail_goods_receipts"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_goods_receipt_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_goods_receipt_items";
CREATE POLICY tenant_isolation ON "retail_goods_receipt_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_supplier_payments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_supplier_payments";
CREATE POLICY tenant_isolation ON "retail_supplier_payments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_orders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_orders";
CREATE POLICY tenant_isolation ON "retail_orders"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_order_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_order_items";
CREATE POLICY tenant_isolation ON "retail_order_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_order_payments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_order_payments";
CREATE POLICY tenant_isolation ON "retail_order_payments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_order_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_order_events";
CREATE POLICY tenant_isolation ON "retail_order_events"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_register_sessions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_register_sessions";
CREATE POLICY tenant_isolation ON "retail_register_sessions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_cash_entries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_cash_entries";
CREATE POLICY tenant_isolation ON "retail_cash_entries"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_deliveries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_deliveries";
CREATE POLICY tenant_isolation ON "retail_deliveries"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_returns" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_returns";
CREATE POLICY tenant_isolation ON "retail_returns"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_return_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_return_items";
CREATE POLICY tenant_isolation ON "retail_return_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_refunds" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_refunds";
CREATE POLICY tenant_isolation ON "retail_refunds"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_promotions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_promotions";
CREATE POLICY tenant_isolation ON "retail_promotions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_wa_connections" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_wa_connections";
CREATE POLICY tenant_isolation ON "retail_wa_connections"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_wa_templates" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_wa_templates";
CREATE POLICY tenant_isolation ON "retail_wa_templates"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_wa_conversations" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_wa_conversations";
CREATE POLICY tenant_isolation ON "retail_wa_conversations"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_wa_messages" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_wa_messages";
CREATE POLICY tenant_isolation ON "retail_wa_messages"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "retail_campaigns" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "retail_campaigns";
CREATE POLICY tenant_isolation ON "retail_campaigns"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Car & Motorcycle OS

ALTER TABLE "auto_vehicles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auto_vehicles";
CREATE POLICY tenant_isolation ON "auto_vehicles"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "auto_appointments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auto_appointments";
CREATE POLICY tenant_isolation ON "auto_appointments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "auto_job_cards" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auto_job_cards";
CREATE POLICY tenant_isolation ON "auto_job_cards"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "auto_job_lines" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auto_job_lines";
CREATE POLICY tenant_isolation ON "auto_job_lines"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "auto_job_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auto_job_events";
CREATE POLICY tenant_isolation ON "auto_job_events"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Training & Coaching OS

ALTER TABLE "training_staff" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_staff";
CREATE POLICY tenant_isolation ON "training_staff"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_courses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_courses";
CREATE POLICY tenant_isolation ON "training_courses"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_batches" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_batches";
CREATE POLICY tenant_isolation ON "training_batches"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_learners" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_learners";
CREATE POLICY tenant_isolation ON "training_learners"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_enrollments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_enrollments";
CREATE POLICY tenant_isolation ON "training_enrollments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_sessions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_sessions";
CREATE POLICY tenant_isolation ON "training_sessions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_attendance" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_attendance";
CREATE POLICY tenant_isolation ON "training_attendance"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_materials" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_materials";
CREATE POLICY tenant_isolation ON "training_materials"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_assignments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_assignments";
CREATE POLICY tenant_isolation ON "training_assignments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_progress" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_progress";
CREATE POLICY tenant_isolation ON "training_progress"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_assessments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_assessments";
CREATE POLICY tenant_isolation ON "training_assessments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_results" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_results";
CREATE POLICY tenant_isolation ON "training_results"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_certificates" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_certificates";
CREATE POLICY tenant_isolation ON "training_certificates"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_fees" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_fees";
CREATE POLICY tenant_isolation ON "training_fees"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "training_feedback" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "training_feedback";
CREATE POLICY tenant_isolation ON "training_feedback"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Property Services OS

ALTER TABLE "ps_jobs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ps_jobs";
CREATE POLICY tenant_isolation ON "ps_jobs"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "ps_job_lines" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ps_job_lines";
CREATE POLICY tenant_isolation ON "ps_job_lines"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "ps_job_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ps_job_events";
CREATE POLICY tenant_isolation ON "ps_job_events"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Computer & Programming OS

ALTER TABLE "tech_files" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_files";
CREATE POLICY tenant_isolation ON "tech_files"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_customer_profiles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_customer_profiles";
CREATE POLICY tenant_isolation ON "tech_customer_profiles"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_contacts" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_contacts";
CREATE POLICY tenant_isolation ON "tech_contacts"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_addresses" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_addresses";
CREATE POLICY tenant_isolation ON "tech_addresses"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_activities" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_activities";
CREATE POLICY tenant_isolation ON "tech_activities"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_lead_profiles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_lead_profiles";
CREATE POLICY tenant_isolation ON "tech_lead_profiles"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_lead_follow_ups" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_lead_follow_ups";
CREATE POLICY tenant_isolation ON "tech_lead_follow_ups"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_project_profiles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_project_profiles";
CREATE POLICY tenant_isolation ON "tech_project_profiles"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_project_members" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_project_members";
CREATE POLICY tenant_isolation ON "tech_project_members"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_task_profiles" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_task_profiles";
CREATE POLICY tenant_isolation ON "tech_task_profiles"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_task_assignees" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_task_assignees";
CREATE POLICY tenant_isolation ON "tech_task_assignees"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_task_comments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_task_comments";
CREATE POLICY tenant_isolation ON "tech_task_comments"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Print & Production OS

ALTER TABLE "print_products" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "print_products";
CREATE POLICY tenant_isolation ON "print_products"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "print_orders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "print_orders";
CREATE POLICY tenant_isolation ON "print_orders"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "print_order_items" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "print_order_items";
CREATE POLICY tenant_isolation ON "print_order_items"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "print_proofs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "print_proofs";
CREATE POLICY tenant_isolation ON "print_proofs"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "print_files" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "print_files";
CREATE POLICY tenant_isolation ON "print_files"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "print_order_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "print_order_events";
CREATE POLICY tenant_isolation ON "print_order_events"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Creative Studio OS (tech_* extras)

ALTER TABLE "tech_packages" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_packages";
CREATE POLICY tenant_isolation ON "tech_packages"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_quotes" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_quotes";
CREATE POLICY tenant_isolation ON "tech_quotes"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "tech_proofs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tech_proofs";
CREATE POLICY tenant_isolation ON "tech_proofs"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

-- Consulting OS

ALTER TABLE "cs_records" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "cs_records";
CREATE POLICY tenant_isolation ON "cs_records"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "cs_record_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "cs_record_events";
CREATE POLICY tenant_isolation ON "cs_record_events"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "cs_meetings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "cs_meetings";
CREATE POLICY tenant_isolation ON "cs_meetings"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "cs_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "cs_documents";
CREATE POLICY tenant_isolation ON "cs_documents"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);

ALTER TABLE "cs_document_versions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "cs_document_versions";
CREATE POLICY tenant_isolation ON "cs_document_versions"
  USING ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid)
  WITH CHECK ("businessId" = nullif(current_setting('app.current_business_id', true), '')::uuid);
