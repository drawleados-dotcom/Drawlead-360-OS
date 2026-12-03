-- Complete Super Admin portal. All changes are additive.

-- Platform staff roles. Existing Super Admins keep full access (OWNER).
CREATE TYPE "PlatformRole" AS ENUM ('OWNER', 'ADMIN', 'SUPPORT', 'BILLING', 'VIEWER');
ALTER TABLE "users" ADD COLUMN "platformRole" "PlatformRole" NOT NULL DEFAULT 'OWNER';

-- Subscription plans (managed manually by the Super Admin; no payment gateway).
CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED');

CREATE TABLE "plans" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceMonthly" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "priceYearly" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "trialDays" INTEGER NOT NULL DEFAULT 14,
    "maxUsers" INTEGER,
    "maxBranches" INTEGER,
    "departments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "plans_key_key" ON "plans"("key");

-- Per-business subscription + module switches. Existing businesses: no plan, TRIAL.
ALTER TABLE "businesses"
  ADD COLUMN "planId" UUID,
  ADD COLUMN "subscriptionStatus" "SubscriptionStatus" NOT NULL DEFAULT 'TRIAL',
  ADD COLUMN "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
  ADD COLUMN "trialEndsAt" TIMESTAMP(3),
  ADD COLUMN "renewsAt" TIMESTAMP(3),
  ADD COLUMN "moduleOverrides" JSONB;
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_planId_fkey"
  FOREIGN KEY ("planId") REFERENCES "plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "businesses_planId_idx" ON "businesses"("planId");

-- Role templates edited in Super Admin keep their permissions across seeds.
ALTER TABLE "roles" ADD COLUMN "permissionsEditedAt" TIMESTAMP(3);

-- Starter plans. Prices are 0 until the Super Admin sets them.
INSERT INTO "plans" ("id", "key", "name", "description", "trialDays", "maxUsers", "maxBranches", "departments", "sortOrder", "updatedAt") VALUES
  (gen_random_uuid(), 'trial', 'Free Trial', 'Everything, for a limited time.', 14, 5, 1, ARRAY['SALES','MARKETING','OPERATIONS','FINANCE','HR','MANAGEMENT'], 0, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'starter', 'Starter', 'Sales, operations and finance for small teams.', 0, 5, 1, ARRAY['SALES','OPERATIONS','FINANCE'], 1, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'growth', 'Growth', 'All departments for growing businesses.', 0, 25, 5, ARRAY['SALES','MARKETING','OPERATIONS','FINANCE','HR','MANAGEMENT'], 2, CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'enterprise', 'Enterprise', 'Unlimited users and branches.', 0, NULL, NULL, ARRAY['SALES','MARKETING','OPERATIONS','FINANCE','HR','MANAGEMENT'], 3, CURRENT_TIMESTAMP);
