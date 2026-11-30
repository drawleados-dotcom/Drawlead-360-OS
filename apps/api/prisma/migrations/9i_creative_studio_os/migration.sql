-- Creative Studio OS: service packages, quotes and proofs on top of the
-- Computer & Programming module set. RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "TechQuoteStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "TechProofStatus" AS ENUM ('PENDING', 'APPROVED', 'CHANGES');

-- AlterTable
ALTER TABLE "tech_project_profiles" ADD COLUMN     "revisionsIncluded" INTEGER;

-- CreateTable
CREATE TABLE "tech_packages" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "price" INTEGER NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'package',
    "deliverables" JSONB,
    "revisions" INTEGER NOT NULL DEFAULT 2,
    "turnaroundDays" INTEGER NOT NULL DEFAULT 7,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_quotes" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "customerId" UUID NOT NULL,
    "leadId" UUID,
    "title" TEXT NOT NULL,
    "status" "TechQuoteStatus" NOT NULL DEFAULT 'DRAFT',
    "items" JSONB NOT NULL,
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 18,
    "taxAmount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "validUntil" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "acceptedBy" TEXT,
    "declineReason" TEXT,
    "notes" TEXT,
    "projectId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tech_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tech_proofs" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "fileId" UUID,
    "link" TEXT,
    "note" TEXT,
    "status" "TechProofStatus" NOT NULL DEFAULT 'PENDING',
    "feedback" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decidedBy" TEXT,
    "recordedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tech_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tech_packages_businessId_isActive_idx" ON "tech_packages"("businessId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "tech_packages_businessId_name_key" ON "tech_packages"("businessId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "tech_quotes_projectId_key" ON "tech_quotes"("projectId");

-- CreateIndex
CREATE INDEX "tech_quotes_businessId_status_idx" ON "tech_quotes"("businessId", "status");

-- CreateIndex
CREATE INDEX "tech_quotes_customerId_idx" ON "tech_quotes"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "tech_quotes_businessId_number_key" ON "tech_quotes"("businessId", "number");

-- CreateIndex
CREATE INDEX "tech_proofs_businessId_idx" ON "tech_proofs"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "tech_proofs_projectId_version_key" ON "tech_proofs"("projectId", "version");

-- AddForeignKey
ALTER TABLE "tech_packages" ADD CONSTRAINT "tech_packages_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_quotes" ADD CONSTRAINT "tech_quotes_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_quotes" ADD CONSTRAINT "tech_quotes_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_quotes" ADD CONSTRAINT "tech_quotes_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_proofs" ADD CONSTRAINT "tech_proofs_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tech_proofs" ADD CONSTRAINT "tech_proofs_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

