-- Agriculture OS: farms, fields (map boundaries), crop seasons, field
-- activities, harvests and produce sales; AGRICULTURE permission department.
-- RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "FarmFieldStatus" AS ENUM ('FALLOW', 'PREPARING', 'PLANTED', 'HARVESTING');

-- CreateEnum
CREATE TYPE "CropSeasonType" AS ENUM ('KHARIF', 'RABI', 'ZAID', 'PERENNIAL');

-- CreateEnum
CREATE TYPE "CropSeasonStatus" AS ENUM ('PLANNED', 'GROWING', 'HARVESTING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "FarmActivityType" AS ENUM ('LAND_PREP', 'SOWING', 'TRANSPLANTING', 'IRRIGATION', 'FERTILIZER', 'PESTICIDE', 'WEEDING', 'PRUNING', 'SCOUTING', 'HARVEST', 'OTHER');

-- CreateEnum
CREATE TYPE "FarmActivityStatus" AS ENUM ('PLANNED', 'DONE', 'SKIPPED');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'AGRICULTURE';

-- CreateTable
CREATE TABLE "farms" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "branchId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "village" TEXT,
    "district" TEXT,
    "state" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "area" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "soilType" TEXT,
    "waterSource" TEXT,
    "ownership" TEXT NOT NULL DEFAULT 'OWNED',
    "leaseRent" INTEGER NOT NULL DEFAULT 0,
    "leaseEnd" DATE,
    "managerUserId" UUID,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm_fields" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "farmId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "soilType" TEXT,
    "irrigation" TEXT,
    "boundary" JSONB,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "status" "FarmFieldStatus" NOT NULL DEFAULT 'FALLOW',
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farm_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "crop_seasons" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "crop" TEXT NOT NULL,
    "variety" TEXT,
    "season" "CropSeasonType" NOT NULL,
    "year" INTEGER NOT NULL,
    "area" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sowingDate" DATE,
    "expectedHarvestDate" DATE,
    "completedAt" DATE,
    "status" "CropSeasonStatus" NOT NULL DEFAULT 'PLANNED',
    "stage" TEXT,
    "expectedYield" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "yieldUnit" TEXT NOT NULL DEFAULT 'quintal',
    "expectedPrice" INTEGER NOT NULL DEFAULT 0,
    "budget" INTEGER NOT NULL DEFAULT 0,
    "isOrganic" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "crop_seasons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "farm_activities" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "seasonId" UUID,
    "type" "FarmActivityType" NOT NULL,
    "title" TEXT NOT NULL,
    "scheduledDate" DATE NOT NULL,
    "status" "FarmActivityStatus" NOT NULL DEFAULT 'PLANNED',
    "completedAt" TIMESTAMP(3),
    "assigneeUserId" UUID,
    "workers" INTEGER NOT NULL DEFAULT 0,
    "labourCost" INTEGER NOT NULL DEFAULT 0,
    "inputCost" INTEGER NOT NULL DEFAULT 0,
    "otherCost" INTEGER NOT NULL DEFAULT 0,
    "inputs" JSONB,
    "observation" TEXT,
    "severity" TEXT,
    "notes" TEXT,
    "createdByUserId" UUID,
    "doneByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "farm_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "harvests" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "seasonId" UUID NOT NULL,
    "fieldId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "grade" TEXT,
    "storage" TEXT,
    "notes" TEXT,
    "recordedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "harvests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "produce_sales" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "seasonId" UUID,
    "customerId" UUID NOT NULL,
    "crop" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "rate" INTEGER NOT NULL,
    "amount" INTEGER NOT NULL,
    "invoiceId" UUID,
    "notes" TEXT,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "produce_sales_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "farms_businessId_idx" ON "farms"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "farms_businessId_code_key" ON "farms"("businessId", "code");

-- CreateIndex
CREATE INDEX "farm_fields_businessId_farmId_idx" ON "farm_fields"("businessId", "farmId");

-- CreateIndex
CREATE UNIQUE INDEX "farm_fields_businessId_code_key" ON "farm_fields"("businessId", "code");

-- CreateIndex
CREATE INDEX "crop_seasons_businessId_status_idx" ON "crop_seasons"("businessId", "status");

-- CreateIndex
CREATE INDEX "crop_seasons_fieldId_idx" ON "crop_seasons"("fieldId");

-- CreateIndex
CREATE UNIQUE INDEX "crop_seasons_businessId_code_key" ON "crop_seasons"("businessId", "code");

-- CreateIndex
CREATE INDEX "farm_activities_businessId_scheduledDate_idx" ON "farm_activities"("businessId", "scheduledDate");

-- CreateIndex
CREATE INDEX "farm_activities_businessId_status_idx" ON "farm_activities"("businessId", "status");

-- CreateIndex
CREATE INDEX "farm_activities_seasonId_idx" ON "farm_activities"("seasonId");

-- CreateIndex
CREATE INDEX "farm_activities_assigneeUserId_idx" ON "farm_activities"("assigneeUserId");

-- CreateIndex
CREATE INDEX "harvests_businessId_date_idx" ON "harvests"("businessId", "date");

-- CreateIndex
CREATE INDEX "harvests_seasonId_idx" ON "harvests"("seasonId");

-- CreateIndex
CREATE UNIQUE INDEX "produce_sales_invoiceId_key" ON "produce_sales"("invoiceId");

-- CreateIndex
CREATE INDEX "produce_sales_businessId_date_idx" ON "produce_sales"("businessId", "date");

-- CreateIndex
CREATE INDEX "produce_sales_customerId_idx" ON "produce_sales"("customerId");

-- CreateIndex
CREATE INDEX "produce_sales_seasonId_idx" ON "produce_sales"("seasonId");

-- CreateIndex
CREATE UNIQUE INDEX "produce_sales_businessId_number_key" ON "produce_sales"("businessId", "number");

-- AddForeignKey
ALTER TABLE "farms" ADD CONSTRAINT "farms_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_fields" ADD CONSTRAINT "farm_fields_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_fields" ADD CONSTRAINT "farm_fields_farmId_fkey" FOREIGN KEY ("farmId") REFERENCES "farms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crop_seasons" ADD CONSTRAINT "crop_seasons_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "crop_seasons" ADD CONSTRAINT "crop_seasons_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "farm_fields"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_activities" ADD CONSTRAINT "farm_activities_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_activities" ADD CONSTRAINT "farm_activities_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "farm_fields"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "farm_activities" ADD CONSTRAINT "farm_activities_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "crop_seasons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "crop_seasons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "harvests" ADD CONSTRAINT "harvests_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "farm_fields"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produce_sales" ADD CONSTRAINT "produce_sales_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produce_sales" ADD CONSTRAINT "produce_sales_seasonId_fkey" FOREIGN KEY ("seasonId") REFERENCES "crop_seasons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produce_sales" ADD CONSTRAINT "produce_sales_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "produce_sales" ADD CONSTRAINT "produce_sales_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

