-- Retail OS: stores & warehouses, catalogue with variants, images, stock per
-- location with reservations, batches & serials, movements and transfers,
-- retail customer profiles (addresses, loyalty, feedback), suppliers, purchase
-- orders, goods receipts & supplier payments, one order book for every sales
-- channel with items, payments and status history, POS register sessions,
-- deliveries, returns & refunds, promotions & coupons, WhatsApp Business
-- Cloud API connection, templates, conversations, messages, webhook inbox and
-- campaigns; RETAIL permission department.
-- RLS policies: prisma/rls.sql (all retail_* tables except the webhook inbox).

-- CreateEnum
CREATE TYPE "RetailLocationType" AS ENUM ('STORE', 'WAREHOUSE');

-- CreateEnum
CREATE TYPE "RetailProductType" AS ENUM ('GROCERY', 'FASHION', 'JEWELLERY', 'ELECTRONICS', 'FURNITURE', 'BEAUTY', 'PHARMACY', 'GENERAL');

-- CreateEnum
CREATE TYPE "RetailProductStatus" AS ENUM ('ACTIVE', 'DRAFT', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RetailMoveType" AS ENUM ('OPENING', 'PURCHASE', 'SALE', 'RETURN', 'TRANSFER_OUT', 'TRANSFER_IN', 'ADJUSTMENT', 'DAMAGE');

-- CreateEnum
CREATE TYPE "RetailSerialStatus" AS ENUM ('IN_STOCK', 'RESERVED', 'SOLD', 'RETURNED', 'DEFECTIVE');

-- CreateEnum
CREATE TYPE "RetailTransferStatus" AS ENUM ('IN_TRANSIT', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RetailChannel" AS ENUM ('STORE', 'WHATSAPP', 'WEBSITE', 'INSTAGRAM', 'FACEBOOK', 'MARKETPLACE', 'WHOLESALE');

-- CreateEnum
CREATE TYPE "RetailOrderStatus" AS ENUM ('DRAFT', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED');

-- CreateEnum
CREATE TYPE "RetailFulfilment" AS ENUM ('IN_STORE', 'PICKUP', 'DELIVERY');

-- CreateEnum
CREATE TYPE "RetailPaymentStatus" AS ENUM ('UNPAID', 'PARTIAL', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "RetailStockState" AS ENUM ('NONE', 'RESERVED', 'DEDUCTED', 'RESTOCKED');

-- CreateEnum
CREATE TYPE "RetailPayMethod" AS ENUM ('CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'WALLET', 'STORE_CREDIT', 'COD', 'OTHER');

-- CreateEnum
CREATE TYPE "RetailRegisterStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "RetailPoStatus" AS ENUM ('DRAFT', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RetailDeliveryStatus" AS ENUM ('PENDING', 'ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RetailReturnStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "RetailReturnResolution" AS ENUM ('REFUND', 'REPLACEMENT', 'STORE_CREDIT');

-- CreateEnum
CREATE TYPE "RetailPromoType" AS ENUM ('PERCENT', 'FLAT');

-- CreateEnum
CREATE TYPE "RetailPromoScope" AS ENUM ('ORDER', 'CATEGORY', 'PRODUCT');

-- CreateEnum
CREATE TYPE "RetailWaConnStatus" AS ENUM ('CONNECTED', 'ERROR', 'DISCONNECTED');

-- CreateEnum
CREATE TYPE "RetailConvStatus" AS ENUM ('NEW_ENQUIRY', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "RetailMsgDirection" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "RetailMsgStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'RECEIVED');

-- CreateEnum
CREATE TYPE "RetailCampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'SENDING', 'SENT', 'CANCELLED');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'RETAIL';

-- CreateTable
CREATE TABLE "retail_locations" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "branchId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "RetailLocationType" NOT NULL DEFAULT 'STORE',
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "phone" TEXT,
    "managerUserId" UUID,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_categories" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "parentId" UUID,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_brands" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_brands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_products" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "productType" "RetailProductType" NOT NULL DEFAULT 'GENERAL',
    "categoryId" UUID,
    "brandId" UUID,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "hsnCode" TEXT,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxInclusive" BOOLEAN NOT NULL DEFAULT true,
    "trackBatches" BOOLEAN NOT NULL DEFAULT false,
    "trackSerials" BOOLEAN NOT NULL DEFAULT false,
    "variantOptions" JSONB NOT NULL DEFAULT '[]',
    "attributes" JSONB NOT NULL DEFAULT '{}',
    "status" "RetailProductStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_variants" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "name" TEXT NOT NULL DEFAULT 'Default',
    "options" JSONB NOT NULL DEFAULT '{}',
    "sku" TEXT NOT NULL,
    "barcode" TEXT,
    "purchasePrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sellingPrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "mrp" DECIMAL(12,2),
    "reorderLevel" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_product_images" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "productId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL DEFAULT 0,
    "storageKey" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_stock" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "onHand" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "reserved" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_stock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_batches" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "batchNo" TEXT NOT NULL,
    "mfgDate" DATE,
    "expiryDate" DATE,
    "quantity" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "costPrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_serials" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "locationId" UUID,
    "serialNo" TEXT NOT NULL,
    "status" "RetailSerialStatus" NOT NULL DEFAULT 'IN_STOCK',
    "orderItemId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_serials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_stock_movements" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "type" "RetailMoveType" NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "balanceAfter" DECIMAL(14,3) NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "batchNo" TEXT,
    "refType" TEXT,
    "refId" UUID,
    "refNumber" TEXT,
    "note" TEXT,
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_stock_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_stock_transfers" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "fromLocationId" UUID NOT NULL,
    "toLocationId" UUID NOT NULL,
    "status" "RetailTransferStatus" NOT NULL DEFAULT 'IN_TRANSIT',
    "note" TEXT,
    "createdByUserId" UUID,
    "receivedByUserId" UUID,
    "receivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_stock_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_stock_transfer_items" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "transferId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "batchNo" TEXT,
    "serials" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "retail_stock_transfer_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_customers" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "waPhone" TEXT,
    "segment" TEXT NOT NULL DEFAULT 'Regular',
    "loyaltyPoints" INTEGER NOT NULL DEFAULT 0,
    "storeCredit" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discountPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "gstin" TEXT,
    "birthday" DATE,
    "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false,
    "whatsappOptInAt" TIMESTAMP(3),
    "smsOptIn" BOOLEAN NOT NULL DEFAULT false,
    "emailOptIn" BOOLEAN NOT NULL DEFAULT false,
    "preferredChannel" TEXT NOT NULL DEFAULT 'WHATSAPP',
    "tags" JSONB NOT NULL DEFAULT '[]',
    "totalSpent" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "ordersCount" INTEGER NOT NULL DEFAULT 0,
    "lastOrderAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_customer_addresses" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "label" TEXT NOT NULL DEFAULT 'Home',
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "landmark" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "phone" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_customer_addresses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_loyalty_entries" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "orderId" UUID,
    "note" TEXT,
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_loyalty_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_feedback" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "customerId" UUID NOT NULL,
    "orderId" UUID,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'STORE',
    "userId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_suppliers" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "gstin" TEXT,
    "address" TEXT,
    "city" TEXT,
    "paymentTermsDays" INTEGER NOT NULL DEFAULT 30,
    "openingBalance" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_purchase_orders" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "supplierId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "status" "RetailPoStatus" NOT NULL DEFAULT 'DRAFT',
    "orderDate" DATE NOT NULL,
    "expectedDate" DATE,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_purchase_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_purchase_order_items" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "poId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "receivedQty" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(12,2) NOT NULL,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "retail_purchase_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_goods_receipts" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "poId" UUID,
    "supplierId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "supplierInvoiceNo" TEXT,
    "supplierInvoiceDate" DATE,
    "dueDate" DATE,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "amountPaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "receivedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_goods_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_goods_receipt_items" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "grnId" UUID NOT NULL,
    "poItemId" UUID,
    "variantId" UUID NOT NULL,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "unitCost" DECIMAL(12,2) NOT NULL,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(14,2) NOT NULL,
    "batchNo" TEXT,
    "expiryDate" DATE,
    "serials" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "retail_goods_receipt_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_supplier_payments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "supplierId" UUID NOT NULL,
    "grnId" UUID,
    "amount" DECIMAL(14,2) NOT NULL,
    "date" DATE NOT NULL,
    "method" "RetailPayMethod" NOT NULL DEFAULT 'BANK_TRANSFER',
    "reference" TEXT,
    "note" TEXT,
    "expenseId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_supplier_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_orders" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "channel" "RetailChannel" NOT NULL,
    "status" "RetailOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "fulfilment" "RetailFulfilment" NOT NULL DEFAULT 'IN_STORE',
    "locationId" UUID NOT NULL,
    "customerId" UUID,
    "customerName" TEXT,
    "customerPhone" TEXT,
    "shippingAddress" JSONB,
    "conversationId" UUID,
    "assignedUserId" UUID,
    "createdByUserId" UUID,
    "registerId" UUID,
    "externalRef" TEXT,
    "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "itemDiscount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "orderDiscount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "promotionId" UUID,
    "couponCode" TEXT,
    "loyaltyRedeemed" INTEGER NOT NULL DEFAULT 0,
    "loyaltyValue" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "loyaltyEarned" INTEGER NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "deliveryCharge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "roundOff" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "amountPaid" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "amountRefunded" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "paymentStatus" "RetailPaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "stockState" "RetailStockState" NOT NULL DEFAULT 'NONE',
    "invoiceId" UUID,
    "notes" TEXT,
    "cancelReason" TEXT,
    "confirmedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_order_items" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "productName" TEXT NOT NULL,
    "variantName" TEXT,
    "sku" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "quantity" DECIMAL(14,3) NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "taxInclusive" BOOLEAN NOT NULL DEFAULT true,
    "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxableValue" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "returnedQty" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "serials" JSONB NOT NULL DEFAULT '[]',
    "batches" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "retail_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_order_payments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "method" "RetailPayMethod" NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "reference" TEXT,
    "registerId" UUID,
    "financePaymentId" UUID,
    "receivedByUserId" UUID,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_order_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_order_events" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT,
    "notified" BOOLEAN NOT NULL DEFAULT false,
    "userId" UUID,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_order_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_register_sessions" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "register" TEXT NOT NULL DEFAULT 'Counter 1',
    "status" "RetailRegisterStatus" NOT NULL DEFAULT 'OPEN',
    "openedByUserId" UUID NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "openingCash" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "closedByUserId" UUID,
    "closedAt" TIMESTAMP(3),
    "expectedCash" DECIMAL(12,2),
    "countedCash" DECIMAL(12,2),
    "difference" DECIMAL(12,2),
    "notes" TEXT,

    CONSTRAINT "retail_register_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_cash_entries" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "userId" UUID,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_cash_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_deliveries" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "orderId" UUID NOT NULL,
    "status" "RetailDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "assignedUserId" UUID,
    "address" JSONB NOT NULL,
    "scheduledFor" TIMESTAMP(3),
    "charge" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "codAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "codCollected" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failReason" TEXT,
    "podName" TEXT,
    "podNote" TEXT,
    "podPhotoKey" TEXT,
    "podPhotoMime" TEXT,
    "podLat" DOUBLE PRECISION,
    "podLng" DOUBLE PRECISION,
    "pickedUpAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_returns" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "orderId" UUID NOT NULL,
    "customerId" UUID,
    "status" "RetailReturnStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" TEXT NOT NULL,
    "resolution" "RetailReturnResolution" NOT NULL DEFAULT 'REFUND',
    "restock" BOOLEAN NOT NULL DEFAULT true,
    "refundAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "replacementOrderId" UUID,
    "notes" TEXT,
    "decisionNote" TEXT,
    "requestedByUserId" UUID,
    "decidedByUserId" UUID,
    "decidedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_return_items" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "returnId" UUID NOT NULL,
    "orderItemId" UUID NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "condition" TEXT NOT NULL DEFAULT 'RESALEABLE',
    "amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "serials" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "retail_return_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_refunds" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "returnId" UUID,
    "amount" DECIMAL(14,2) NOT NULL,
    "method" "RetailPayMethod" NOT NULL,
    "reference" TEXT,
    "reason" TEXT,
    "expenseId" UUID,
    "createdByUserId" UUID,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_refunds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_promotions" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "type" "RetailPromoType" NOT NULL DEFAULT 'PERCENT',
    "value" DECIMAL(12,2) NOT NULL,
    "scope" "RetailPromoScope" NOT NULL DEFAULT 'ORDER',
    "categoryIds" JSONB NOT NULL DEFAULT '[]',
    "productIds" JSONB NOT NULL DEFAULT '[]',
    "minOrderValue" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "maxDiscount" DECIMAL(12,2),
    "segments" JSONB NOT NULL DEFAULT '[]',
    "channels" JSONB NOT NULL DEFAULT '[]',
    "usageLimit" INTEGER,
    "perCustomerLimit" INTEGER,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_promotions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_wa_connections" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "phoneNumberId" TEXT NOT NULL,
    "wabaId" TEXT NOT NULL,
    "displayPhone" TEXT,
    "verifiedName" TEXT,
    "qualityRating" TEXT,
    "accessTokenEnc" TEXT NOT NULL,
    "tokenLast4" TEXT NOT NULL,
    "status" "RetailWaConnStatus" NOT NULL DEFAULT 'CONNECTED',
    "lastError" TEXT,
    "lastWebhookAt" TIMESTAMP(3),
    "connectedByUserId" UUID,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_wa_connections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_wa_templates" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "bodyText" TEXT,
    "paramCount" INTEGER NOT NULL DEFAULT 0,
    "components" JSONB NOT NULL DEFAULT '[]',
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_wa_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_wa_conversations" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "waId" TEXT NOT NULL,
    "profileName" TEXT,
    "customerId" UUID,
    "status" "RetailConvStatus" NOT NULL DEFAULT 'NEW_ENQUIRY',
    "assignedUserId" UUID,
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "lastMessageAt" TIMESTAMP(3),
    "lastInboundAt" TIMESTAMP(3),
    "lastMessagePreview" TEXT,
    "optedOut" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_wa_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_wa_messages" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "direction" "RetailMsgDirection" NOT NULL,
    "waMessageId" TEXT,
    "type" TEXT NOT NULL DEFAULT 'text',
    "body" TEXT,
    "templateName" TEXT,
    "templateLang" TEXT,
    "templateParams" JSONB,
    "media" JSONB,
    "status" "RetailMsgStatus" NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "orderId" UUID,
    "campaignId" UUID,
    "sentByUserId" UUID,
    "statusAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_wa_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_wa_webhook_events" (
    "id" UUID NOT NULL,
    "businessId" UUID,
    "phoneNumberId" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "retail_wa_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retail_campaigns" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "templateName" TEXT NOT NULL,
    "templateLang" TEXT NOT NULL,
    "params" JSONB NOT NULL DEFAULT '[]',
    "audience" JSONB NOT NULL DEFAULT '{}',
    "promotionId" UUID,
    "status" "RetailCampaignStatus" NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retail_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "retail_locations_businessId_idx" ON "retail_locations"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_locations_businessId_code_key" ON "retail_locations"("businessId", "code");

-- CreateIndex
CREATE INDEX "retail_categories_businessId_parentId_idx" ON "retail_categories"("businessId", "parentId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_brands_businessId_name_key" ON "retail_brands"("businessId", "name");

-- CreateIndex
CREATE INDEX "retail_products_businessId_status_idx" ON "retail_products"("businessId", "status");

-- CreateIndex
CREATE INDEX "retail_products_businessId_categoryId_idx" ON "retail_products"("businessId", "categoryId");

-- CreateIndex
CREATE INDEX "retail_products_businessId_name_idx" ON "retail_products"("businessId", "name");

-- CreateIndex
CREATE INDEX "retail_variants_productId_idx" ON "retail_variants"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_variants_businessId_sku_key" ON "retail_variants"("businessId", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "retail_variants_businessId_barcode_key" ON "retail_variants"("businessId", "barcode");

-- CreateIndex
CREATE INDEX "retail_product_images_productId_sortOrder_idx" ON "retail_product_images"("productId", "sortOrder");

-- CreateIndex
CREATE INDEX "retail_product_images_businessId_idx" ON "retail_product_images"("businessId");

-- CreateIndex
CREATE INDEX "retail_stock_businessId_locationId_idx" ON "retail_stock"("businessId", "locationId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_stock_variantId_locationId_key" ON "retail_stock"("variantId", "locationId");

-- CreateIndex
CREATE INDEX "retail_batches_businessId_expiryDate_idx" ON "retail_batches"("businessId", "expiryDate");

-- CreateIndex
CREATE UNIQUE INDEX "retail_batches_variantId_locationId_batchNo_key" ON "retail_batches"("variantId", "locationId", "batchNo");

-- CreateIndex
CREATE INDEX "retail_serials_businessId_serialNo_idx" ON "retail_serials"("businessId", "serialNo");

-- CreateIndex
CREATE INDEX "retail_serials_variantId_locationId_status_idx" ON "retail_serials"("variantId", "locationId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "retail_serials_variantId_serialNo_key" ON "retail_serials"("variantId", "serialNo");

-- CreateIndex
CREATE INDEX "retail_stock_movements_businessId_createdAt_idx" ON "retail_stock_movements"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "retail_stock_movements_variantId_createdAt_idx" ON "retail_stock_movements"("variantId", "createdAt");

-- CreateIndex
CREATE INDEX "retail_stock_movements_locationId_createdAt_idx" ON "retail_stock_movements"("locationId", "createdAt");

-- CreateIndex
CREATE INDEX "retail_stock_transfers_businessId_status_idx" ON "retail_stock_transfers"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "retail_stock_transfers_businessId_number_key" ON "retail_stock_transfers"("businessId", "number");

-- CreateIndex
CREATE INDEX "retail_stock_transfer_items_transferId_idx" ON "retail_stock_transfer_items"("transferId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_customers_customerId_key" ON "retail_customers"("customerId");

-- CreateIndex
CREATE INDEX "retail_customers_businessId_segment_idx" ON "retail_customers"("businessId", "segment");

-- CreateIndex
CREATE UNIQUE INDEX "retail_customers_businessId_waPhone_key" ON "retail_customers"("businessId", "waPhone");

-- CreateIndex
CREATE INDEX "retail_customer_addresses_customerId_idx" ON "retail_customer_addresses"("customerId");

-- CreateIndex
CREATE INDEX "retail_customer_addresses_businessId_idx" ON "retail_customer_addresses"("businessId");

-- CreateIndex
CREATE INDEX "retail_loyalty_entries_customerId_createdAt_idx" ON "retail_loyalty_entries"("customerId", "createdAt");

-- CreateIndex
CREATE INDEX "retail_loyalty_entries_businessId_idx" ON "retail_loyalty_entries"("businessId");

-- CreateIndex
CREATE INDEX "retail_feedback_businessId_createdAt_idx" ON "retail_feedback"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "retail_feedback_customerId_idx" ON "retail_feedback"("customerId");

-- CreateIndex
CREATE INDEX "retail_suppliers_businessId_name_idx" ON "retail_suppliers"("businessId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "retail_suppliers_businessId_code_key" ON "retail_suppliers"("businessId", "code");

-- CreateIndex
CREATE INDEX "retail_purchase_orders_businessId_status_idx" ON "retail_purchase_orders"("businessId", "status");

-- CreateIndex
CREATE INDEX "retail_purchase_orders_supplierId_idx" ON "retail_purchase_orders"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_purchase_orders_businessId_number_key" ON "retail_purchase_orders"("businessId", "number");

-- CreateIndex
CREATE INDEX "retail_purchase_order_items_poId_idx" ON "retail_purchase_order_items"("poId");

-- CreateIndex
CREATE INDEX "retail_goods_receipts_businessId_receivedAt_idx" ON "retail_goods_receipts"("businessId", "receivedAt");

-- CreateIndex
CREATE INDEX "retail_goods_receipts_supplierId_idx" ON "retail_goods_receipts"("supplierId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_goods_receipts_businessId_number_key" ON "retail_goods_receipts"("businessId", "number");

-- CreateIndex
CREATE INDEX "retail_goods_receipt_items_grnId_idx" ON "retail_goods_receipt_items"("grnId");

-- CreateIndex
CREATE INDEX "retail_supplier_payments_supplierId_date_idx" ON "retail_supplier_payments"("supplierId", "date");

-- CreateIndex
CREATE INDEX "retail_supplier_payments_businessId_date_idx" ON "retail_supplier_payments"("businessId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "retail_orders_invoiceId_key" ON "retail_orders"("invoiceId");

-- CreateIndex
CREATE INDEX "retail_orders_businessId_status_idx" ON "retail_orders"("businessId", "status");

-- CreateIndex
CREATE INDEX "retail_orders_businessId_channel_createdAt_idx" ON "retail_orders"("businessId", "channel", "createdAt");

-- CreateIndex
CREATE INDEX "retail_orders_businessId_createdAt_idx" ON "retail_orders"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "retail_orders_customerId_idx" ON "retail_orders"("customerId");

-- CreateIndex
CREATE INDEX "retail_orders_conversationId_idx" ON "retail_orders"("conversationId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_orders_businessId_number_key" ON "retail_orders"("businessId", "number");

-- CreateIndex
CREATE INDEX "retail_order_items_orderId_idx" ON "retail_order_items"("orderId");

-- CreateIndex
CREATE INDEX "retail_order_items_businessId_variantId_idx" ON "retail_order_items"("businessId", "variantId");

-- CreateIndex
CREATE INDEX "retail_order_payments_orderId_idx" ON "retail_order_payments"("orderId");

-- CreateIndex
CREATE INDEX "retail_order_payments_businessId_receivedAt_idx" ON "retail_order_payments"("businessId", "receivedAt");

-- CreateIndex
CREATE INDEX "retail_order_payments_registerId_idx" ON "retail_order_payments"("registerId");

-- CreateIndex
CREATE INDEX "retail_order_events_orderId_at_idx" ON "retail_order_events"("orderId", "at");

-- CreateIndex
CREATE INDEX "retail_register_sessions_businessId_status_idx" ON "retail_register_sessions"("businessId", "status");

-- CreateIndex
CREATE INDEX "retail_register_sessions_locationId_openedAt_idx" ON "retail_register_sessions"("locationId", "openedAt");

-- CreateIndex
CREATE INDEX "retail_cash_entries_sessionId_idx" ON "retail_cash_entries"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_deliveries_orderId_key" ON "retail_deliveries"("orderId");

-- CreateIndex
CREATE INDEX "retail_deliveries_businessId_status_idx" ON "retail_deliveries"("businessId", "status");

-- CreateIndex
CREATE INDEX "retail_deliveries_assignedUserId_status_idx" ON "retail_deliveries"("assignedUserId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "retail_deliveries_businessId_number_key" ON "retail_deliveries"("businessId", "number");

-- CreateIndex
CREATE INDEX "retail_returns_businessId_status_idx" ON "retail_returns"("businessId", "status");

-- CreateIndex
CREATE INDEX "retail_returns_orderId_idx" ON "retail_returns"("orderId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_returns_businessId_number_key" ON "retail_returns"("businessId", "number");

-- CreateIndex
CREATE INDEX "retail_return_items_returnId_idx" ON "retail_return_items"("returnId");

-- CreateIndex
CREATE INDEX "retail_refunds_businessId_at_idx" ON "retail_refunds"("businessId", "at");

-- CreateIndex
CREATE INDEX "retail_refunds_orderId_idx" ON "retail_refunds"("orderId");

-- CreateIndex
CREATE INDEX "retail_promotions_businessId_active_idx" ON "retail_promotions"("businessId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "retail_promotions_businessId_code_key" ON "retail_promotions"("businessId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "retail_wa_connections_businessId_key" ON "retail_wa_connections"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_wa_connections_phoneNumberId_key" ON "retail_wa_connections"("phoneNumberId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_wa_templates_businessId_name_language_key" ON "retail_wa_templates"("businessId", "name", "language");

-- CreateIndex
CREATE INDEX "retail_wa_conversations_businessId_lastMessageAt_idx" ON "retail_wa_conversations"("businessId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "retail_wa_conversations_businessId_status_idx" ON "retail_wa_conversations"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "retail_wa_conversations_businessId_waId_key" ON "retail_wa_conversations"("businessId", "waId");

-- CreateIndex
CREATE UNIQUE INDEX "retail_wa_messages_waMessageId_key" ON "retail_wa_messages"("waMessageId");

-- CreateIndex
CREATE INDEX "retail_wa_messages_conversationId_createdAt_idx" ON "retail_wa_messages"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "retail_wa_messages_status_nextAttemptAt_idx" ON "retail_wa_messages"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "retail_wa_messages_campaignId_idx" ON "retail_wa_messages"("campaignId");

-- CreateIndex
CREATE INDEX "retail_wa_messages_businessId_createdAt_idx" ON "retail_wa_messages"("businessId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "retail_wa_webhook_events_dedupeKey_key" ON "retail_wa_webhook_events"("dedupeKey");

-- CreateIndex
CREATE INDEX "retail_wa_webhook_events_processedAt_receivedAt_idx" ON "retail_wa_webhook_events"("processedAt", "receivedAt");

-- CreateIndex
CREATE INDEX "retail_campaigns_businessId_status_idx" ON "retail_campaigns"("businessId", "status");

-- AddForeignKey
ALTER TABLE "retail_locations" ADD CONSTRAINT "retail_locations_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_locations" ADD CONSTRAINT "retail_locations_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_categories" ADD CONSTRAINT "retail_categories_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_categories" ADD CONSTRAINT "retail_categories_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "retail_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_brands" ADD CONSTRAINT "retail_brands_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_products" ADD CONSTRAINT "retail_products_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_products" ADD CONSTRAINT "retail_products_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "retail_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_products" ADD CONSTRAINT "retail_products_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "retail_brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_variants" ADD CONSTRAINT "retail_variants_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_variants" ADD CONSTRAINT "retail_variants_productId_fkey" FOREIGN KEY ("productId") REFERENCES "retail_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_product_images" ADD CONSTRAINT "retail_product_images_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_product_images" ADD CONSTRAINT "retail_product_images_productId_fkey" FOREIGN KEY ("productId") REFERENCES "retail_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock" ADD CONSTRAINT "retail_stock_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock" ADD CONSTRAINT "retail_stock_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "retail_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock" ADD CONSTRAINT "retail_stock_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "retail_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_batches" ADD CONSTRAINT "retail_batches_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_batches" ADD CONSTRAINT "retail_batches_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "retail_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_batches" ADD CONSTRAINT "retail_batches_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "retail_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_serials" ADD CONSTRAINT "retail_serials_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_serials" ADD CONSTRAINT "retail_serials_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "retail_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_serials" ADD CONSTRAINT "retail_serials_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "retail_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock_movements" ADD CONSTRAINT "retail_stock_movements_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock_movements" ADD CONSTRAINT "retail_stock_movements_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "retail_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock_movements" ADD CONSTRAINT "retail_stock_movements_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "retail_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock_transfers" ADD CONSTRAINT "retail_stock_transfers_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock_transfer_items" ADD CONSTRAINT "retail_stock_transfer_items_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_stock_transfer_items" ADD CONSTRAINT "retail_stock_transfer_items_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "retail_stock_transfers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_customers" ADD CONSTRAINT "retail_customers_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_customers" ADD CONSTRAINT "retail_customers_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_customer_addresses" ADD CONSTRAINT "retail_customer_addresses_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_customer_addresses" ADD CONSTRAINT "retail_customer_addresses_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_loyalty_entries" ADD CONSTRAINT "retail_loyalty_entries_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_loyalty_entries" ADD CONSTRAINT "retail_loyalty_entries_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_feedback" ADD CONSTRAINT "retail_feedback_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_feedback" ADD CONSTRAINT "retail_feedback_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_suppliers" ADD CONSTRAINT "retail_suppliers_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_purchase_orders" ADD CONSTRAINT "retail_purchase_orders_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_purchase_orders" ADD CONSTRAINT "retail_purchase_orders_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "retail_suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_purchase_order_items" ADD CONSTRAINT "retail_purchase_order_items_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_purchase_order_items" ADD CONSTRAINT "retail_purchase_order_items_poId_fkey" FOREIGN KEY ("poId") REFERENCES "retail_purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_goods_receipts" ADD CONSTRAINT "retail_goods_receipts_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_goods_receipts" ADD CONSTRAINT "retail_goods_receipts_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "retail_suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_goods_receipts" ADD CONSTRAINT "retail_goods_receipts_poId_fkey" FOREIGN KEY ("poId") REFERENCES "retail_purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_goods_receipt_items" ADD CONSTRAINT "retail_goods_receipt_items_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_goods_receipt_items" ADD CONSTRAINT "retail_goods_receipt_items_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "retail_goods_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_supplier_payments" ADD CONSTRAINT "retail_supplier_payments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_supplier_payments" ADD CONSTRAINT "retail_supplier_payments_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "retail_suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_supplier_payments" ADD CONSTRAINT "retail_supplier_payments_grnId_fkey" FOREIGN KEY ("grnId") REFERENCES "retail_goods_receipts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_orders" ADD CONSTRAINT "retail_orders_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_orders" ADD CONSTRAINT "retail_orders_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "retail_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_orders" ADD CONSTRAINT "retail_orders_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_orders" ADD CONSTRAINT "retail_orders_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_orders" ADD CONSTRAINT "retail_orders_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "retail_wa_conversations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_order_items" ADD CONSTRAINT "retail_order_items_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_order_items" ADD CONSTRAINT "retail_order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "retail_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_order_payments" ADD CONSTRAINT "retail_order_payments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_order_payments" ADD CONSTRAINT "retail_order_payments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "retail_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_order_events" ADD CONSTRAINT "retail_order_events_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_order_events" ADD CONSTRAINT "retail_order_events_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "retail_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_register_sessions" ADD CONSTRAINT "retail_register_sessions_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_register_sessions" ADD CONSTRAINT "retail_register_sessions_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "retail_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_cash_entries" ADD CONSTRAINT "retail_cash_entries_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_cash_entries" ADD CONSTRAINT "retail_cash_entries_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "retail_register_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_deliveries" ADD CONSTRAINT "retail_deliveries_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_deliveries" ADD CONSTRAINT "retail_deliveries_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "retail_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_returns" ADD CONSTRAINT "retail_returns_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_returns" ADD CONSTRAINT "retail_returns_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "retail_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_return_items" ADD CONSTRAINT "retail_return_items_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_return_items" ADD CONSTRAINT "retail_return_items_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "retail_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_refunds" ADD CONSTRAINT "retail_refunds_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_refunds" ADD CONSTRAINT "retail_refunds_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "retail_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_refunds" ADD CONSTRAINT "retail_refunds_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "retail_returns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_promotions" ADD CONSTRAINT "retail_promotions_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_wa_connections" ADD CONSTRAINT "retail_wa_connections_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_wa_templates" ADD CONSTRAINT "retail_wa_templates_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_wa_conversations" ADD CONSTRAINT "retail_wa_conversations_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_wa_conversations" ADD CONSTRAINT "retail_wa_conversations_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_wa_messages" ADD CONSTRAINT "retail_wa_messages_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_wa_messages" ADD CONSTRAINT "retail_wa_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "retail_wa_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "retail_campaigns" ADD CONSTRAINT "retail_campaigns_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Stock can never go negative or be reserved beyond what is on hand (no overselling,
-- even if two tills sell the last unit at the same moment).
ALTER TABLE "retail_stock" ADD CONSTRAINT "retail_stock_quantities_check" CHECK ("onHand" >= 0 AND "reserved" >= 0 AND "reserved" <= "onHand");
ALTER TABLE "retail_batches" ADD CONSTRAINT "retail_batches_quantity_check" CHECK ("quantity" >= 0);
ALTER TABLE "retail_customers" ADD CONSTRAINT "retail_customers_balances_check" CHECK ("loyaltyPoints" >= 0 AND "storeCredit" >= 0);
