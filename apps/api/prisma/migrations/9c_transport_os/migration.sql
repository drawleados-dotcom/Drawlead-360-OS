-- Transport & Shipping OS: hubs/warehouses, vehicles, drivers, shipments with
-- tracking events, routes, trips with stops and GPS pings, vehicle expenses,
-- maintenance, driver payments, warehouse stock, freight bookings, documents
-- and customer enquiries; TRANSPORT permission department.
-- RLS policies: prisma/rls.sql.

-- CreateEnum
CREATE TYPE "TransportHubType" AS ENUM ('BRANCH', 'WAREHOUSE', 'DEPOT', 'HUB');

-- CreateEnum
CREATE TYPE "VehicleStatus" AS ENUM ('AVAILABLE', 'ON_TRIP', 'MAINTENANCE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "DriverStatus" AS ENUM ('AVAILABLE', 'ON_TRIP', 'OFF_DUTY', 'ON_LEAVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "ShipmentStatus" AS ENUM ('BOOKED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'AT_HUB', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'RETURNED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ShipmentMode" AS ENUM ('ROAD', 'AIR', 'SEA', 'RAIL');

-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('PLANNED', 'DISPATCHED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TripStopType" AS ENUM ('PICKUP', 'DELIVERY', 'HUB', 'WAYPOINT');

-- CreateEnum
CREATE TYPE "TripStopStatus" AS ENUM ('PENDING', 'ARRIVED', 'DONE', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "MaintenanceStatus" AS ENUM ('SCHEDULED', 'IN_PROGRESS', 'DONE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "FreightStatus" AS ENUM ('ENQUIRY', 'BOOKED', 'CARGO_RECEIVED', 'DEPARTED', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS_CLEARED', 'DELIVERED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WarehouseMoveType" AS ENUM ('IN', 'OUT', 'TRANSFER', 'ADJUST');

-- CreateEnum
CREATE TYPE "TransportEnquiryStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- AlterEnum
ALTER TYPE "Department" ADD VALUE 'TRANSPORT';

-- CreateTable
CREATE TABLE "transport_hubs" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "branchId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "TransportHubType" NOT NULL DEFAULT 'BRANCH',
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "phone" TEXT,
    "managerUserId" UUID,
    "capacitySqft" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transport_hubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "hubId" UUID,
    "registrationNo" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "make" TEXT,
    "model" TEXT,
    "year" INTEGER,
    "capacityKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "capacityCbm" DOUBLE PRECISION,
    "fuelType" TEXT NOT NULL DEFAULT 'Diesel',
    "ownership" TEXT NOT NULL DEFAULT 'OWNED',
    "status" "VehicleStatus" NOT NULL DEFAULT 'AVAILABLE',
    "odometerKm" INTEGER NOT NULL DEFAULT 0,
    "expectedKmpl" DOUBLE PRECISION,
    "registrationExpiry" DATE,
    "insurancePolicy" TEXT,
    "insuranceExpiry" DATE,
    "permitExpiry" DATE,
    "fitnessExpiry" DATE,
    "pollutionExpiry" DATE,
    "serviceIntervalKm" INTEGER NOT NULL DEFAULT 10000,
    "lastLat" DOUBLE PRECISION,
    "lastLng" DOUBLE PRECISION,
    "lastSpeedKmh" DOUBLE PRECISION,
    "lastSeenAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "drivers" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "hubId" UUID,
    "userId" UUID,
    "employeeId" UUID,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "address" TEXT,
    "licenceNo" TEXT,
    "licenceType" TEXT,
    "licenceExpiry" DATE,
    "joinDate" DATE,
    "emergencyContact" TEXT,
    "status" "DriverStatus" NOT NULL DEFAULT 'AVAILABLE',
    "vehicleId" UUID,
    "payType" TEXT NOT NULL DEFAULT 'MONTHLY',
    "payRate" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "drivers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "trackingCode" TEXT NOT NULL,
    "customerId" UUID,
    "senderName" TEXT NOT NULL,
    "senderPhone" TEXT,
    "senderAddress" TEXT NOT NULL,
    "senderCity" TEXT,
    "senderPincode" TEXT,
    "pickupLat" DOUBLE PRECISION,
    "pickupLng" DOUBLE PRECISION,
    "receiverName" TEXT NOT NULL,
    "receiverPhone" TEXT,
    "receiverAddress" TEXT NOT NULL,
    "receiverCity" TEXT,
    "receiverPincode" TEXT,
    "deliveryLat" DOUBLE PRECISION,
    "deliveryLng" DOUBLE PRECISION,
    "type" TEXT NOT NULL DEFAULT 'Parcel',
    "service" TEXT NOT NULL DEFAULT 'Standard',
    "mode" "ShipmentMode" NOT NULL DEFAULT 'ROAD',
    "international" BOOLEAN NOT NULL DEFAULT false,
    "packages" INTEGER NOT NULL DEFAULT 1,
    "weightKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lengthCm" DOUBLE PRECISION,
    "widthCm" DOUBLE PRECISION,
    "heightCm" DOUBLE PRECISION,
    "chargeableKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "contents" TEXT,
    "declaredValue" INTEGER NOT NULL DEFAULT 0,
    "codAmount" INTEGER NOT NULL DEFAULT 0,
    "codCollectedAt" TIMESTAMP(3),
    "instructions" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'BOOKED',
    "pickupDate" TIMESTAMP(3),
    "expectedDelivery" TIMESTAMP(3),
    "pickedUpAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "failReason" TEXT,
    "originHubId" UUID,
    "destHubId" UUID,
    "currentHubId" UUID,
    "tripId" UUID,
    "driverId" UUID,
    "freightBookingId" UUID,
    "distanceKm" DOUBLE PRECISION,
    "freightCharge" INTEGER NOT NULL DEFAULT 0,
    "fuelSurcharge" INTEGER NOT NULL DEFAULT 0,
    "otherCharges" INTEGER NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxAmount" INTEGER NOT NULL DEFAULT 0,
    "totalCharge" INTEGER NOT NULL DEFAULT 0,
    "invoiceId" UUID,
    "podName" TEXT,
    "podSignature" TEXT,
    "podPhotoId" UUID,
    "podNote" TEXT,
    "podAt" TIMESTAMP(3),
    "podLat" DOUBLE PRECISION,
    "podLng" DOUBLE PRECISION,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shipment_events" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "shipmentId" UUID NOT NULL,
    "status" "ShipmentStatus",
    "title" TEXT NOT NULL,
    "note" TEXT,
    "location" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "byUserId" UUID,

    CONSTRAINT "shipment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transport_routes" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "originName" TEXT NOT NULL,
    "originLat" DOUBLE PRECISION,
    "originLng" DOUBLE PRECISION,
    "destName" TEXT NOT NULL,
    "destLat" DOUBLE PRECISION,
    "destLng" DOUBLE PRECISION,
    "stops" JSONB NOT NULL DEFAULT '[]',
    "distanceKm" DOUBLE PRECISION,
    "durationMin" INTEGER,
    "geometry" JSONB,
    "distanceSource" TEXT,
    "standardRate" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transport_routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "routeId" UUID,
    "vehicleId" UUID,
    "driverId" UUID,
    "status" "TripStatus" NOT NULL DEFAULT 'PLANNED',
    "plannedStart" TIMESTAMP(3),
    "plannedEnd" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "startOdometer" INTEGER,
    "endOdometer" INTEGER,
    "plannedDistanceKm" DOUBLE PRECISION,
    "plannedDurationMin" INTEGER,
    "actualDistanceKm" DOUBLE PRECISION,
    "geometry" JSONB,
    "eta" TIMESTAMP(3),
    "lastLat" DOUBLE PRECISION,
    "lastLng" DOUBLE PRECISION,
    "lastPingAt" TIMESTAMP(3),
    "offRoute" BOOLEAN NOT NULL DEFAULT false,
    "offRouteKm" DOUBLE PRECISION,
    "loadKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "freightAmount" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trip_stops" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "type" "TripStopType" NOT NULL,
    "shipmentId" UUID,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "plannedAt" TIMESTAMP(3),
    "status" "TripStopStatus" NOT NULL DEFAULT 'PENDING',
    "arrivedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "trip_stops_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_locations" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "vehicleId" UUID,
    "tripId" UUID,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "speedKmh" DOUBLE PRECISION,
    "heading" DOUBLE PRECISION,
    "accuracyM" DOUBLE PRECISION,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_expenses" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "vehicleId" UUID,
    "tripId" UUID,
    "driverId" UUID,
    "type" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "litres" DOUBLE PRECISION,
    "odometerKm" INTEGER,
    "date" DATE NOT NULL,
    "vendor" TEXT,
    "note" TEXT,
    "paymentMethod" TEXT,
    "expenseId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_maintenance" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "status" "MaintenanceStatus" NOT NULL DEFAULT 'SCHEDULED',
    "dueDate" DATE,
    "dueOdometerKm" INTEGER,
    "completedDate" DATE,
    "odometerKm" INTEGER,
    "cost" INTEGER NOT NULL DEFAULT 0,
    "vendor" TEXT,
    "notes" TEXT,
    "expenseId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vehicle_maintenance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "driver_payments" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "tripId" UUID,
    "type" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "periodFrom" DATE,
    "periodTo" DATE,
    "method" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "expenseId" UUID,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse_items" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "hubId" UUID NOT NULL,
    "customerId" UUID,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unit" TEXT NOT NULL DEFAULT 'pcs',
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "location" TEXT,
    "reorderLevel" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "weightKg" DOUBLE PRECISION,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouse_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouse_movements" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "hubId" UUID NOT NULL,
    "itemId" UUID,
    "shipmentId" UUID,
    "type" "WarehouseMoveType" NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL,
    "fromLocation" TEXT,
    "toLocation" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "byUserId" UUID,

    CONSTRAINT "warehouse_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "freight_bookings" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "customerId" UUID,
    "mode" "ShipmentMode" NOT NULL DEFAULT 'SEA',
    "direction" TEXT NOT NULL DEFAULT 'EXPORT',
    "incoterm" TEXT,
    "carrier" TEXT,
    "vesselFlight" TEXT,
    "voyageNo" TEXT,
    "blAwbNo" TEXT,
    "originPort" TEXT NOT NULL,
    "destinationPort" TEXT NOT NULL,
    "pickupAddress" TEXT,
    "deliveryAddress" TEXT,
    "cutoffDate" TIMESTAMP(3),
    "etd" TIMESTAMP(3),
    "eta" TIMESTAMP(3),
    "atd" TIMESTAMP(3),
    "ata" TIMESTAMP(3),
    "status" "FreightStatus" NOT NULL DEFAULT 'BOOKED',
    "commodity" TEXT,
    "cargoDescription" TEXT,
    "hsCode" TEXT,
    "packages" INTEGER NOT NULL DEFAULT 0,
    "grossWeightKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "volumeCbm" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hazardous" BOOLEAN NOT NULL DEFAULT false,
    "freightCharge" INTEGER NOT NULL DEFAULT 0,
    "otherCharges" INTEGER NOT NULL DEFAULT 0,
    "costAmount" INTEGER NOT NULL DEFAULT 0,
    "taxRate" DOUBLE PRECISION NOT NULL DEFAULT 18,
    "invoiceId" UUID,
    "notes" TEXT,
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "freight_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "freight_containers" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT '40HC',
    "sealNo" TEXT,
    "tareKg" DOUBLE PRECISION,
    "grossKg" DOUBLE PRECISION,
    "packages" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'PLANNED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "freight_containers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "freight_milestones" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "location" TEXT,
    "plannedAt" TIMESTAMP(3),
    "actualAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "freight_milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transport_documents" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" UUID NOT NULL,
    "docType" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "number" TEXT,
    "expiresOn" DATE,
    "mimeType" TEXT,
    "size" INTEGER NOT NULL DEFAULT 0,
    "storageKey" TEXT,
    "sharedWithClient" BOOLEAN NOT NULL DEFAULT false,
    "uploadedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transport_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transport_enquiries" (
    "id" UUID NOT NULL,
    "businessId" UUID NOT NULL,
    "number" TEXT NOT NULL,
    "customerId" UUID,
    "shipmentId" UUID,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'PHONE',
    "type" TEXT NOT NULL DEFAULT 'QUOTE',
    "subject" TEXT NOT NULL,
    "message" TEXT,
    "status" "TransportEnquiryStatus" NOT NULL DEFAULT 'OPEN',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "assignedUserId" UUID,
    "log" JSONB NOT NULL DEFAULT '[]',
    "resolvedAt" TIMESTAMP(3),
    "createdByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transport_enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "transport_hubs_businessId_idx" ON "transport_hubs"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "transport_hubs_businessId_code_key" ON "transport_hubs"("businessId", "code");

-- CreateIndex
CREATE INDEX "vehicles_businessId_status_idx" ON "vehicles"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "vehicles_businessId_registrationNo_key" ON "vehicles"("businessId", "registrationNo");

-- CreateIndex
CREATE INDEX "drivers_businessId_status_idx" ON "drivers"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_businessId_code_key" ON "drivers"("businessId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "drivers_businessId_userId_key" ON "drivers"("businessId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_trackingCode_key" ON "shipments"("trackingCode");

-- CreateIndex
CREATE INDEX "shipments_businessId_status_idx" ON "shipments"("businessId", "status");

-- CreateIndex
CREATE INDEX "shipments_customerId_idx" ON "shipments"("customerId");

-- CreateIndex
CREATE INDEX "shipments_tripId_idx" ON "shipments"("tripId");

-- CreateIndex
CREATE INDEX "shipments_driverId_idx" ON "shipments"("driverId");

-- CreateIndex
CREATE INDEX "shipments_invoiceId_idx" ON "shipments"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "shipments_businessId_number_key" ON "shipments"("businessId", "number");

-- CreateIndex
CREATE INDEX "shipment_events_shipmentId_at_idx" ON "shipment_events"("shipmentId", "at");

-- CreateIndex
CREATE INDEX "shipment_events_businessId_at_idx" ON "shipment_events"("businessId", "at");

-- CreateIndex
CREATE INDEX "transport_routes_businessId_idx" ON "transport_routes"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "transport_routes_businessId_code_key" ON "transport_routes"("businessId", "code");

-- CreateIndex
CREATE INDEX "trips_businessId_status_idx" ON "trips"("businessId", "status");

-- CreateIndex
CREATE INDEX "trips_driverId_idx" ON "trips"("driverId");

-- CreateIndex
CREATE INDEX "trips_vehicleId_idx" ON "trips"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "trips_businessId_number_key" ON "trips"("businessId", "number");

-- CreateIndex
CREATE INDEX "trip_stops_tripId_seq_idx" ON "trip_stops"("tripId", "seq");

-- CreateIndex
CREATE INDEX "trip_stops_shipmentId_idx" ON "trip_stops"("shipmentId");

-- CreateIndex
CREATE INDEX "vehicle_locations_tripId_at_idx" ON "vehicle_locations"("tripId", "at");

-- CreateIndex
CREATE INDEX "vehicle_locations_vehicleId_at_idx" ON "vehicle_locations"("vehicleId", "at");

-- CreateIndex
CREATE INDEX "vehicle_locations_businessId_at_idx" ON "vehicle_locations"("businessId", "at");

-- CreateIndex
CREATE INDEX "vehicle_expenses_businessId_date_idx" ON "vehicle_expenses"("businessId", "date");

-- CreateIndex
CREATE INDEX "vehicle_expenses_vehicleId_idx" ON "vehicle_expenses"("vehicleId");

-- CreateIndex
CREATE INDEX "vehicle_expenses_tripId_idx" ON "vehicle_expenses"("tripId");

-- CreateIndex
CREATE INDEX "vehicle_maintenance_businessId_status_idx" ON "vehicle_maintenance"("businessId", "status");

-- CreateIndex
CREATE INDEX "vehicle_maintenance_vehicleId_idx" ON "vehicle_maintenance"("vehicleId");

-- CreateIndex
CREATE INDEX "driver_payments_businessId_date_idx" ON "driver_payments"("businessId", "date");

-- CreateIndex
CREATE INDEX "driver_payments_driverId_idx" ON "driver_payments"("driverId");

-- CreateIndex
CREATE INDEX "warehouse_items_businessId_idx" ON "warehouse_items"("businessId");

-- CreateIndex
CREATE UNIQUE INDEX "warehouse_items_hubId_sku_key" ON "warehouse_items"("hubId", "sku");

-- CreateIndex
CREATE INDEX "warehouse_movements_businessId_date_idx" ON "warehouse_movements"("businessId", "date");

-- CreateIndex
CREATE INDEX "warehouse_movements_hubId_date_idx" ON "warehouse_movements"("hubId", "date");

-- CreateIndex
CREATE INDEX "warehouse_movements_itemId_idx" ON "warehouse_movements"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "freight_bookings_invoiceId_key" ON "freight_bookings"("invoiceId");

-- CreateIndex
CREATE INDEX "freight_bookings_businessId_status_idx" ON "freight_bookings"("businessId", "status");

-- CreateIndex
CREATE INDEX "freight_bookings_customerId_idx" ON "freight_bookings"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "freight_bookings_businessId_number_key" ON "freight_bookings"("businessId", "number");

-- CreateIndex
CREATE INDEX "freight_containers_bookingId_idx" ON "freight_containers"("bookingId");

-- CreateIndex
CREATE INDEX "freight_containers_businessId_idx" ON "freight_containers"("businessId");

-- CreateIndex
CREATE INDEX "freight_milestones_bookingId_seq_idx" ON "freight_milestones"("bookingId", "seq");

-- CreateIndex
CREATE INDEX "freight_milestones_businessId_idx" ON "freight_milestones"("businessId");

-- CreateIndex
CREATE INDEX "transport_documents_businessId_entityType_entityId_idx" ON "transport_documents"("businessId", "entityType", "entityId");

-- CreateIndex
CREATE INDEX "transport_documents_businessId_expiresOn_idx" ON "transport_documents"("businessId", "expiresOn");

-- CreateIndex
CREATE INDEX "transport_enquiries_businessId_status_idx" ON "transport_enquiries"("businessId", "status");

-- CreateIndex
CREATE INDEX "transport_enquiries_customerId_idx" ON "transport_enquiries"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "transport_enquiries_businessId_number_key" ON "transport_enquiries"("businessId", "number");

-- AddForeignKey
ALTER TABLE "transport_hubs" ADD CONSTRAINT "transport_hubs_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_hubId_fkey" FOREIGN KEY ("hubId") REFERENCES "transport_hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_hubId_fkey" FOREIGN KEY ("hubId") REFERENCES "transport_hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "drivers" ADD CONSTRAINT "drivers_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_originHubId_fkey" FOREIGN KEY ("originHubId") REFERENCES "transport_hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_destHubId_fkey" FOREIGN KEY ("destHubId") REFERENCES "transport_hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_currentHubId_fkey" FOREIGN KEY ("currentHubId") REFERENCES "transport_hubs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_freightBookingId_fkey" FOREIGN KEY ("freightBookingId") REFERENCES "freight_bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_routes" ADD CONSTRAINT "transport_routes_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "transport_routes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trip_stops" ADD CONSTRAINT "trip_stops_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "shipments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_locations" ADD CONSTRAINT "vehicle_locations_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_locations" ADD CONSTRAINT "vehicle_locations_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_locations" ADD CONSTRAINT "vehicle_locations_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_expenses" ADD CONSTRAINT "vehicle_expenses_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_maintenance" ADD CONSTRAINT "vehicle_maintenance_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_maintenance" ADD CONSTRAINT "vehicle_maintenance_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_payments" ADD CONSTRAINT "driver_payments_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_payments" ADD CONSTRAINT "driver_payments_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "drivers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "driver_payments" ADD CONSTRAINT "driver_payments_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "trips"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_items" ADD CONSTRAINT "warehouse_items_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_items" ADD CONSTRAINT "warehouse_items_hubId_fkey" FOREIGN KEY ("hubId") REFERENCES "transport_hubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_items" ADD CONSTRAINT "warehouse_items_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_hubId_fkey" FOREIGN KEY ("hubId") REFERENCES "transport_hubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "warehouse_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouse_movements" ADD CONSTRAINT "warehouse_movements_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "shipments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "freight_bookings" ADD CONSTRAINT "freight_bookings_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "freight_bookings" ADD CONSTRAINT "freight_bookings_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "freight_bookings" ADD CONSTRAINT "freight_bookings_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "freight_containers" ADD CONSTRAINT "freight_containers_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "freight_containers" ADD CONSTRAINT "freight_containers_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "freight_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "freight_milestones" ADD CONSTRAINT "freight_milestones_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "freight_milestones" ADD CONSTRAINT "freight_milestones_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "freight_bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_documents" ADD CONSTRAINT "transport_documents_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_enquiries" ADD CONSTRAINT "transport_enquiries_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_enquiries" ADD CONSTRAINT "transport_enquiries_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_enquiries" ADD CONSTRAINT "transport_enquiries_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "shipments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

