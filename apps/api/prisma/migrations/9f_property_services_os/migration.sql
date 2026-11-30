-- Property Services OS: service jobs (request, quote, schedule, checklist,
-- completion), quote lines and history; PROPERTY_SERVICES department.
-- RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "PsJobStatus" AS ENUM ('REQUESTED', 'QUOTED', 'ACCEPTED', 'DECLINED', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'PROPERTY_SERVICES';

-- CreateTable
CREATE TABLE "ps_jobs" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "customerId" UUID NOT NULL,
    "service" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "siteAddress" TEXT NOT NULL,
    "siteType" TEXT,
    "siteArea" DOUBLE PRECISION,
    "status" "PsJobStatus" NOT NULL DEFAULT 'REQUESTED',
    "source" TEXT NOT NULL DEFAULT 'STAFF',
    "preferredDate" DATE,
    "scheduledStart" TIMESTAMP(3),
    "scheduledEnd" TIMESTAMP(3),
    "leadUserId" UUID,
    "teamUserIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "discount" INTEGER NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "taxAmount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "quoteRevision" INTEGER NOT NULL DEFAULT 0,
    "quotedAt" TIMESTAMP(3),
    "quoteValidUntil" DATE,
    "acceptedAt" TIMESTAMP(3),
    "acceptedBy" TEXT,
    "checklist" JSONB,
    "remarks" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "completedByUserId" UUID,
    "invoiceId" UUID,
    "rating" INTEGER,
    "feedback" TEXT,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ps_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ps_job_lines" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "jobId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unit" TEXT NOT NULL DEFAULT 'job',
    "rate" INTEGER NOT NULL DEFAULT 0,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ps_job_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ps_job_events" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "jobId" UUID NOT NULL,
    "status" TEXT,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "actorUserId" UUID,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ps_job_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ps_jobs_invoiceId_key" ON "ps_jobs"("invoiceId");

-- CreateIndex
CREATE INDEX "ps_jobs_businessId_status_idx" ON "ps_jobs"("businessId", "status");

-- CreateIndex
CREATE INDEX "ps_jobs_businessId_scheduledStart_idx" ON "ps_jobs"("businessId", "scheduledStart");

-- CreateIndex
CREATE INDEX "ps_jobs_customerId_idx" ON "ps_jobs"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "ps_jobs_businessId_number_key" ON "ps_jobs"("businessId", "number");

-- CreateIndex
CREATE INDEX "ps_job_lines_jobId_idx" ON "ps_job_lines"("jobId");

-- CreateIndex
CREATE INDEX "ps_job_lines_businessId_idx" ON "ps_job_lines"("businessId");

-- CreateIndex
CREATE INDEX "ps_job_events_jobId_createdAt_idx" ON "ps_job_events"("jobId", "createdAt");

-- CreateIndex
CREATE INDEX "ps_job_events_businessId_idx" ON "ps_job_events"("businessId");

-- AddForeignKey
ALTER TABLE "ps_jobs" ADD CONSTRAINT "ps_jobs_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ps_jobs" ADD CONSTRAINT "ps_jobs_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ps_jobs" ADD CONSTRAINT "ps_jobs_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ps_job_lines" ADD CONSTRAINT "ps_job_lines_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ps_job_lines" ADD CONSTRAINT "ps_job_lines_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ps_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ps_job_events" ADD CONSTRAINT "ps_job_events_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ps_job_events" ADD CONSTRAINT "ps_job_events_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ps_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

