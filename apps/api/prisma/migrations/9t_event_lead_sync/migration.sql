-- BOSS events: push each registration to Drawlead OS (Boss2026 leads).

-- AlterTable
ALTER TABLE "event_states" ADD COLUMN "leadSyncUrl" TEXT,
ADD COLUMN "leadSyncKey" TEXT,
ADD COLUMN "leadSyncKeyHint" TEXT,
ADD COLUMN "leadSyncUpdatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "event_registrations" ADD COLUMN "leadSyncStatus" TEXT,
ADD COLUMN "leadSyncedAt" TIMESTAMP(3),
ADD COLUMN "leadSyncError" TEXT;
