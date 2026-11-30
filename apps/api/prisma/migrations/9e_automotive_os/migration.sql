-- Car & Motorcycle OS: vehicles, service appointments, job cards (estimate,
-- approval, work, QC, delivery), job lines and history; AUTOMOTIVE department.
-- RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "AutoJobStatus" AS ENUM ('RECEIVED', 'INSPECTION', 'ESTIMATE_SENT', 'APPROVED', 'REJECTED', 'IN_PROGRESS', 'WAITING_PARTS', 'QUALITY_CHECK', 'READY', 'DELIVERED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'AUTOMOTIVE';

-- CreateTable
CREATE TABLE "auto_vehicles" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'CAR',
    "regNumber" TEXT NOT NULL,
    "make" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "variant" TEXT,
    "year" INTEGER,
    "fuel" TEXT,
    "transmission" TEXT,
    "color" TEXT,
    "vin" TEXT,
    "engineNumber" TEXT,
    "odometer" INTEGER NOT NULL DEFAULT 0,
    "insuranceExpiry" DATE,
    "lastServiceAt" TIMESTAMP(3),
    "nextServiceDate" DATE,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auto_appointments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "service" TEXT NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'BOOKED',
    "source" TEXT NOT NULL DEFAULT 'STAFF',
    "advisorUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auto_job_cards" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "customerId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "appointmentId" UUID,
    "status" "AutoJobStatus" NOT NULL DEFAULT 'RECEIVED',
    "odometerIn" INTEGER NOT NULL DEFAULT 0,
    "fuelLevel" TEXT,
    "complaints" TEXT NOT NULL,
    "inspectionNotes" TEXT,
    "advisorUserId" UUID,
    "mechanicUserId" UUID,
    "promisedAt" TIMESTAMP(3),
    "discount" INTEGER NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "taxAmount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "estimateRevision" INTEGER NOT NULL DEFAULT 0,
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "qc" JSONB,
    "qcByUserId" UUID,
    "qcAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "deliveredByUserId" UUID,
    "invoiceId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "auto_job_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auto_job_lines" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "jobCardId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "itemId" UUID,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "rate" INTEGER NOT NULL DEFAULT 0,
    "amount" INTEGER NOT NULL DEFAULT 0,
    "issuedQty" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auto_job_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auto_job_events" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "jobCardId" UUID NOT NULL,
    "status" TEXT,
    "action" TEXT NOT NULL,
    "note" TEXT,
    "actorUserId" UUID,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auto_job_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "auto_vehicles_businessId_idx" ON "auto_vehicles"("businessId");

-- CreateIndex
CREATE INDEX "auto_vehicles_customerId_idx" ON "auto_vehicles"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "auto_vehicles_businessId_regNumber_key" ON "auto_vehicles"("businessId", "regNumber");

-- CreateIndex
CREATE INDEX "auto_appointments_businessId_scheduledAt_idx" ON "auto_appointments"("businessId", "scheduledAt");

-- CreateIndex
CREATE INDEX "auto_appointments_vehicleId_idx" ON "auto_appointments"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "auto_job_cards_appointmentId_key" ON "auto_job_cards"("appointmentId");

-- CreateIndex
CREATE UNIQUE INDEX "auto_job_cards_invoiceId_key" ON "auto_job_cards"("invoiceId");

-- CreateIndex
CREATE INDEX "auto_job_cards_businessId_status_idx" ON "auto_job_cards"("businessId", "status");

-- CreateIndex
CREATE INDEX "auto_job_cards_vehicleId_idx" ON "auto_job_cards"("vehicleId");

-- CreateIndex
CREATE INDEX "auto_job_cards_customerId_idx" ON "auto_job_cards"("customerId");

-- CreateIndex
CREATE INDEX "auto_job_cards_mechanicUserId_idx" ON "auto_job_cards"("mechanicUserId");

-- CreateIndex
CREATE UNIQUE INDEX "auto_job_cards_businessId_number_key" ON "auto_job_cards"("businessId", "number");

-- CreateIndex
CREATE INDEX "auto_job_lines_jobCardId_idx" ON "auto_job_lines"("jobCardId");

-- CreateIndex
CREATE INDEX "auto_job_lines_businessId_idx" ON "auto_job_lines"("businessId");

-- CreateIndex
CREATE INDEX "auto_job_events_jobCardId_createdAt_idx" ON "auto_job_events"("jobCardId", "createdAt");

-- CreateIndex
CREATE INDEX "auto_job_events_businessId_idx" ON "auto_job_events"("businessId");

-- AddForeignKey
ALTER TABLE "auto_vehicles" ADD CONSTRAINT "auto_vehicles_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_vehicles" ADD CONSTRAINT "auto_vehicles_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_appointments" ADD CONSTRAINT "auto_appointments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_appointments" ADD CONSTRAINT "auto_appointments_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_appointments" ADD CONSTRAINT "auto_appointments_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "auto_vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_cards" ADD CONSTRAINT "auto_job_cards_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_cards" ADD CONSTRAINT "auto_job_cards_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_cards" ADD CONSTRAINT "auto_job_cards_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "auto_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_cards" ADD CONSTRAINT "auto_job_cards_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "auto_appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_cards" ADD CONSTRAINT "auto_job_cards_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_lines" ADD CONSTRAINT "auto_job_lines_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_lines" ADD CONSTRAINT "auto_job_lines_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "auto_job_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_lines" ADD CONSTRAINT "auto_job_lines_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "inventory_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_events" ADD CONSTRAINT "auto_job_events_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auto_job_events" ADD CONSTRAINT "auto_job_events_jobCardId_fkey" FOREIGN KEY ("jobCardId") REFERENCES "auto_job_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

