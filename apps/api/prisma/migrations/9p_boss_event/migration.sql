-- BNI BOSS 2026 exhibition: registrations, automatic preview queue, previews and
-- activity log. Platform-level tables (no tenant data, no RLS). All additive.

-- CreateEnum
CREATE TYPE "EventQueueStatus" AS ENUM ('WAITING', 'ACTIVE', 'COMPLETED', 'MANUALLY_SERVED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "EventPreviewMode" AS ENUM ('AUTO', 'MANUAL', 'ADMIN');

-- CreateEnum
CREATE TYPE "EventPreviewStatus" AS ENUM ('LOADING', 'ACTIVE', 'ENDED', 'FAILED');

-- CreateEnum
CREATE TYPE "EventWhatsappStatus" AS ENUM ('NONE', 'PENDING', 'SENDING', 'SENT', 'FAILED', 'NOT_CONFIGURED');

-- CreateTable
CREATE TABLE "event_states" (
    "eventKey" TEXT NOT NULL,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    "activeRegistrationId" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_states_pkey" PRIMARY KEY ("eventKey")
);

-- CreateTable
CREATE TABLE "event_registrations" (
    "id" UUID NOT NULL,
    "eventKey" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "userId" UUID,
    "accountId" UUID,
    "businessId" UUID,
    "customerName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "businessName" TEXT NOT NULL,
    "industryKey" TEXT,
    "industryLabel" TEXT NOT NULL,
    "industrySlug" TEXT NOT NULL,
    "customerSlug" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "previewPath" TEXT NOT NULL,
    "accessKey" TEXT NOT NULL,
    "urlStatus" TEXT NOT NULL DEFAULT 'GENERATED',
    "startedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3) NOT NULL,
    "formSeconds" INTEGER,
    "osStartedAt" TIMESTAMP(3),
    "osCompletedAt" TIMESTAMP(3),
    "urlGeneratedAt" TIMESTAMP(3),
    "queueStatus" "EventQueueStatus" NOT NULL DEFAULT 'WAITING',
    "queuedAt" TIMESTAMP(3),
    "activeAt" TIMESTAMP(3),
    "activeDeviceId" TEXT,
    "completedAt" TIMESTAMP(3),
    "manuallyServedAt" TIMESTAMP(3),
    "skippedAt" TIMESTAMP(3),
    "autoSkippedAt" TIMESTAMP(3),
    "waStatus" "EventWhatsappStatus" NOT NULL DEFAULT 'NONE',
    "waNumber" TEXT,
    "waClickedAt" TIMESTAMP(3),
    "waRequestedAt" TIMESTAMP(3),
    "waSentAt" TIMESTAMP(3),
    "waAttempts" INTEGER NOT NULL DEFAULT 0,
    "waLastError" TEXT,
    "waMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_previews" (
    "id" UUID NOT NULL,
    "registrationId" UUID NOT NULL,
    "mode" "EventPreviewMode" NOT NULL,
    "status" "EventPreviewStatus" NOT NULL DEFAULT 'LOADING',
    "deviceId" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "durationSeconds" INTEGER,
    "failureReason" TEXT,

    CONSTRAINT "event_previews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_activities" (
    "id" UUID NOT NULL,
    "seq" SERIAL NOT NULL,
    "registrationId" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deviceId" TEXT,
    "data" JSONB,

    CONSTRAINT "event_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "event_states_activeRegistrationId_key" ON "event_states"("activeRegistrationId");

-- CreateIndex
CREATE UNIQUE INDEX "event_registrations_accessKey_key" ON "event_registrations"("accessKey");

-- CreateIndex
CREATE INDEX "event_registrations_eventKey_queueStatus_seq_idx" ON "event_registrations"("eventKey", "queueStatus", "seq");

-- CreateIndex
CREATE INDEX "event_registrations_userId_idx" ON "event_registrations"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "event_registrations_eventKey_seq_key" ON "event_registrations"("eventKey", "seq");

-- CreateIndex
CREATE UNIQUE INDEX "event_registrations_eventKey_code_key" ON "event_registrations"("eventKey", "code");

-- CreateIndex
CREATE INDEX "event_previews_registrationId_requestedAt_idx" ON "event_previews"("registrationId", "requestedAt");

-- CreateIndex
CREATE INDEX "event_activities_registrationId_at_idx" ON "event_activities"("registrationId", "at");

-- AddForeignKey
ALTER TABLE "event_registrations" ADD CONSTRAINT "event_registrations_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_previews" ADD CONSTRAINT "event_previews_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "event_registrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_activities" ADD CONSTRAINT "event_activities_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "event_registrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

