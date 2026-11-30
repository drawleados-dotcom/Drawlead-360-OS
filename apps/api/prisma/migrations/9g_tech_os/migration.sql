-- Computer & Programming OS: 12 branded products on one shared module set.
-- TECH department for its permissions; tech_files for logos & attachments.
-- RLS policies: prisma/rls.sql.

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'TECH';

-- CreateTable
CREATE TABLE "tech_files" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tech_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tech_files_storageKey_key" ON "tech_files"("storageKey");

-- CreateIndex
CREATE INDEX "tech_files_businessId_entityType_entityId_idx" ON "tech_files"("businessId", "entityType", "entityId");

-- AddForeignKey
ALTER TABLE "tech_files" ADD CONSTRAINT "tech_files_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ── Phase 2: CRM, leads, projects, tasks ──────────────────────────────────
-- CreateEnum
CREATE TYPE "TechCustomerType" AS ENUM ('COMPANY', 'INDIVIDUAL');

-- CreateEnum
CREATE TYPE "TechCustomerStatus" AS ENUM ('PROSPECT', 'ACTIVE', 'INACTIVE', 'BLOCKED');

-- CreateEnum
CREATE TYPE "TechLeadStatus" AS ENUM ('NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'CONVERTED', 'LOST');

-- CreateEnum
CREATE TYPE "TechProjectStatus" AS ENUM ('PLANNING', 'NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TechTaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TechActivityKind" AS ENUM ('NOTE', 'CALL', 'EMAIL', 'MEETING', 'MESSAGE', 'SYSTEM');

-- CreateEnum
CREATE TYPE "TechFollowUpStatus" AS ENUM ('PENDING', 'DONE', 'CANCELLED');

-- CreateTable
CREATE TABLE "tech_customer_profiles" (
    "customerId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "branchId" UUID,
    "code" TEXT NOT NULL,
    "type" "TechCustomerType" NOT NULL DEFAULT 'COMPANY',
    "category" TEXT,
    "status" "TechCustomerStatus" NOT NULL DEFAULT 'ACTIVE',
    "industry" TEXT,
    "website" TEXT,
    "taxId" TEXT,
    "tags" JSONB,
    "ownerUserId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_customer_profiles_pkey" PRIMARY KEY ("customerId")
);

-- CreateTable
CREATE TABLE "tech_contacts" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_addresses" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "city" TEXT,
    "state" TEXT,
    "postalCode" TEXT,
    "country" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_activities" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "customerId" UUID,
    "kind" "TechActivityKind" NOT NULL DEFAULT 'NOTE',
    "subject" TEXT,
    "content" TEXT,
    "metadata" JSONB,
    "actorUserId" UUID,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tech_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_lead_profiles" (
    "leadId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "status" "TechLeadStatus" NOT NULL DEFAULT 'NEW',
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "expectedCloseAt" TIMESTAMP(3),
    "lostAt" TIMESTAMP(3),
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_lead_profiles_pkey" PRIMARY KEY ("leadId")
);

-- CreateTable
CREATE TABLE "tech_lead_follow_ups" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "leadId" UUID NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "mode" TEXT NOT NULL,
    "note" TEXT,
    "status" "TechFollowUpStatus" NOT NULL DEFAULT 'PENDING',
    "outcome" TEXT,
    "assignedUserId" UUID,
    "completedAt" TIMESTAMP(3),
    "completedByUserId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_lead_follow_ups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_project_profiles" (
    "projectId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "status" "TechProjectStatus" NOT NULL DEFAULT 'PLANNING',
    "budget" INTEGER NOT NULL DEFAULT 0,
    "actualEndDate" TIMESTAMP(3),
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_project_profiles_pkey" PRIMARY KEY ("projectId")
);

-- CreateTable
CREATE TABLE "tech_project_members" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tech_project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_task_profiles" (
    "taskId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "status" "TechTaskStatus" NOT NULL DEFAULT 'TODO',
    "category" TEXT,
    "startDate" TIMESTAMP(3),
    "estimateHours" DOUBLE PRECISION,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_task_profiles_pkey" PRIMARY KEY ("taskId")
);

-- CreateTable
CREATE TABLE "tech_task_assignees" (
    "taskId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tech_task_assignees_pkey" PRIMARY KEY ("taskId","userId")
);

-- CreateTable
CREATE TABLE "tech_task_comments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tech_customer_profiles_businessId_status_idx" ON "tech_customer_profiles"("businessId", "status");

-- CreateIndex
CREATE INDEX "tech_customer_profiles_ownerUserId_idx" ON "tech_customer_profiles"("ownerUserId");

-- CreateIndex
CREATE UNIQUE INDEX "tech_customer_profiles_businessId_code_key" ON "tech_customer_profiles"("businessId", "code");

-- CreateIndex
CREATE INDEX "tech_contacts_businessId_idx" ON "tech_contacts"("businessId");

-- CreateIndex
CREATE INDEX "tech_contacts_customerId_idx" ON "tech_contacts"("customerId");

-- CreateIndex
CREATE INDEX "tech_addresses_businessId_idx" ON "tech_addresses"("businessId");

-- CreateIndex
CREATE INDEX "tech_addresses_customerId_idx" ON "tech_addresses"("customerId");

-- CreateIndex
CREATE INDEX "tech_activities_businessId_entityType_entityId_occurredAt_idx" ON "tech_activities"("businessId", "entityType", "entityId", "occurredAt");

-- CreateIndex
CREATE INDEX "tech_activities_businessId_customerId_occurredAt_idx" ON "tech_activities"("businessId", "customerId", "occurredAt");

-- CreateIndex
CREATE INDEX "tech_activities_businessId_occurredAt_idx" ON "tech_activities"("businessId", "occurredAt");

-- CreateIndex
CREATE INDEX "tech_lead_profiles_businessId_status_idx" ON "tech_lead_profiles"("businessId", "status");

-- CreateIndex
CREATE INDEX "tech_lead_follow_ups_businessId_status_dueAt_idx" ON "tech_lead_follow_ups"("businessId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "tech_lead_follow_ups_leadId_idx" ON "tech_lead_follow_ups"("leadId");

-- CreateIndex
CREATE INDEX "tech_project_profiles_businessId_status_idx" ON "tech_project_profiles"("businessId", "status");

-- CreateIndex
CREATE INDEX "tech_project_members_businessId_idx" ON "tech_project_members"("businessId");

-- CreateIndex
CREATE INDEX "tech_project_members_userId_idx" ON "tech_project_members"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "tech_project_members_projectId_userId_key" ON "tech_project_members"("projectId", "userId");

-- CreateIndex
CREATE INDEX "tech_task_profiles_businessId_status_idx" ON "tech_task_profiles"("businessId", "status");

-- CreateIndex
CREATE INDEX "tech_task_assignees_businessId_idx" ON "tech_task_assignees"("businessId");

-- CreateIndex
CREATE INDEX "tech_task_assignees_userId_idx" ON "tech_task_assignees"("userId");

-- CreateIndex
CREATE INDEX "tech_task_comments_businessId_idx" ON "tech_task_comments"("businessId");

-- CreateIndex
CREATE INDEX "tech_task_comments_taskId_createdAt_idx" ON "tech_task_comments"("taskId", "createdAt");

-- AddForeignKey
ALTER TABLE "tech_customer_profiles" ADD CONSTRAINT "tech_customer_profiles_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_customer_profiles" ADD CONSTRAINT "tech_customer_profiles_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_contacts" ADD CONSTRAINT "tech_contacts_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_contacts" ADD CONSTRAINT "tech_contacts_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_addresses" ADD CONSTRAINT "tech_addresses_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_addresses" ADD CONSTRAINT "tech_addresses_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_activities" ADD CONSTRAINT "tech_activities_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_lead_profiles" ADD CONSTRAINT "tech_lead_profiles_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_lead_profiles" ADD CONSTRAINT "tech_lead_profiles_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_lead_follow_ups" ADD CONSTRAINT "tech_lead_follow_ups_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_lead_follow_ups" ADD CONSTRAINT "tech_lead_follow_ups_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_project_profiles" ADD CONSTRAINT "tech_project_profiles_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_project_profiles" ADD CONSTRAINT "tech_project_profiles_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_project_members" ADD CONSTRAINT "tech_project_members_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_project_members" ADD CONSTRAINT "tech_project_members_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_project_members" ADD CONSTRAINT "tech_project_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_profiles" ADD CONSTRAINT "tech_task_profiles_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_profiles" ADD CONSTRAINT "tech_task_profiles_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_assignees" ADD CONSTRAINT "tech_task_assignees_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_assignees" ADD CONSTRAINT "tech_task_assignees_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_assignees" ADD CONSTRAINT "tech_task_assignees_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_comments" ADD CONSTRAINT "tech_task_comments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_comments" ADD CONSTRAINT "tech_task_comments_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_task_comments" ADD CONSTRAINT "tech_task_comments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

