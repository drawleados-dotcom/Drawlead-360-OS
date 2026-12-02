-- Print & Production OS: printers, embroidery, promotional products, sign makers.
-- Estimates → orders / job tickets → proofs → production stages → delivery.
-- RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "PrintPricing" AS ENUM ('PIECE', 'AREA', 'STITCH');

-- CreateEnum
CREATE TYPE "PrintOrderStatus" AS ENUM ('DRAFT', 'QUOTED', 'CONFIRMED', 'PROOFING', 'PRE_PRESS', 'PRODUCTION', 'FINISHING', 'READY', 'DELIVERED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PrintProofStatus" AS ENUM ('PENDING', 'APPROVED', 'CHANGES');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'PRINT';

-- CreateTable
CREATE TABLE "print_products" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "pricing" "PrintPricing" NOT NULL DEFAULT 'PIECE',
    "unitLabel" TEXT NOT NULL DEFAULT 'piece',
    "rate" DOUBLE PRECISION NOT NULL,
    "slabs" JSONB,
    "options" JSONB,
    "setupCharge" INTEGER NOT NULL DEFAULT 0,
    "minQty" INTEGER NOT NULL DEFAULT 1,
    "turnaroundDays" INTEGER NOT NULL DEFAULT 3,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_orders" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "branchId" UUID,
    "number" TEXT NOT NULL,
    "customerId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "status" "PrintOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "rush" BOOLEAN NOT NULL DEFAULT false,
    "dueDate" TIMESTAMP(3),
    "proofRequired" BOOLEAN NOT NULL DEFAULT true,
    "delivery" TEXT NOT NULL DEFAULT 'PICKUP',
    "deliveryAddress" TEXT,
    "designerUserId" UUID,
    "operatorUserId" UUID,
    "machine" TEXT,
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "discount" INTEGER NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 18,
    "taxAmount" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "quotedAt" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "receivedBy" TEXT,
    "notes" TEXT,
    "invoiceId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_order_items" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "productId" UUID,
    "description" TEXT NOT NULL,
    "pricing" "PrintPricing" NOT NULL DEFAULT 'PIECE',
    "unitLabel" TEXT NOT NULL DEFAULT 'piece',
    "quantity" INTEGER NOT NULL,
    "width" DOUBLE PRECISION,
    "height" DOUBLE PRECISION,
    "stitches" INTEGER,
    "rate" DOUBLE PRECISION NOT NULL,
    "options" JSONB,
    "setupCharge" INTEGER NOT NULL DEFAULT 0,
    "amount" INTEGER NOT NULL,
    "specs" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "print_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_proofs" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "version" INTEGER NOT NULL,
    "fileId" UUID,
    "note" TEXT,
    "status" "PrintProofStatus" NOT NULL DEFAULT 'PENDING',
    "feedback" TEXT,
    "decidedAt" TIMESTAMP(3),
    "decidedBy" TEXT,
    "recordedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "print_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_files" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "uploadedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "print_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_order_events" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "action" TEXT NOT NULL,
    "status" TEXT,
    "note" TEXT,
    "actorUserId" UUID,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "print_order_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "print_products_businessId_isActive_idx" ON "print_products"("businessId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "print_products_businessId_name_key" ON "print_products"("businessId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "print_orders_invoiceId_key" ON "print_orders"("invoiceId");

-- CreateIndex
CREATE INDEX "print_orders_businessId_status_idx" ON "print_orders"("businessId", "status");

-- CreateIndex
CREATE INDEX "print_orders_customerId_idx" ON "print_orders"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "print_orders_businessId_number_key" ON "print_orders"("businessId", "number");

-- CreateIndex
CREATE INDEX "print_order_items_orderId_idx" ON "print_order_items"("orderId");

-- CreateIndex
CREATE INDEX "print_order_items_businessId_idx" ON "print_order_items"("businessId");

-- CreateIndex
CREATE INDEX "print_proofs_businessId_idx" ON "print_proofs"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "print_proofs_orderId_version_key" ON "print_proofs"("orderId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "print_files_storageKey_key" ON "print_files"("storageKey");

-- CreateIndex
CREATE INDEX "print_files_businessId_orderId_idx" ON "print_files"("businessId", "orderId");

-- CreateIndex
CREATE INDEX "print_order_events_orderId_createdAt_idx" ON "print_order_events"("orderId", "createdAt");

-- CreateIndex
CREATE INDEX "print_order_events_businessId_idx" ON "print_order_events"("businessId");

-- AddForeignKey
ALTER TABLE "print_products" ADD CONSTRAINT "print_products_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_orders" ADD CONSTRAINT "print_orders_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_orders" ADD CONSTRAINT "print_orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_orders" ADD CONSTRAINT "print_orders_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_order_items" ADD CONSTRAINT "print_order_items_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_order_items" ADD CONSTRAINT "print_order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "print_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_order_items" ADD CONSTRAINT "print_order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "print_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_proofs" ADD CONSTRAINT "print_proofs_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_proofs" ADD CONSTRAINT "print_proofs_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "print_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_proofs" ADD CONSTRAINT "print_proofs_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "print_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_files" ADD CONSTRAINT "print_files_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_files" ADD CONSTRAINT "print_files_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "print_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_order_events" ADD CONSTRAINT "print_order_events_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_order_events" ADD CONSTRAINT "print_order_events_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "print_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

