-- BNI BOSS 2026: registration numbers BOSS-001, a unique id per registration
-- ("boss26-4821") and the preview link /event/{uniqueId}.

-- AlterTable
ALTER TABLE "event_registrations" ADD COLUMN "uniqueId" TEXT;

-- Existing rows: a 4-digit id from seq (7919 is coprime with 9000, so seq 1..9000 never collide).
UPDATE "event_registrations"
SET "uniqueId" = 'boss26-' || (1000 + (("seq" * 7919) % 9000))::text
WHERE "eventKey" = 'boss-2026';

UPDATE "event_registrations"
SET "code" = 'BOSS-' || lpad("seq"::text, 3, '0'),
    "previewPath" = '/event/' || "uniqueId"
WHERE "eventKey" = 'boss-2026';

-- Any other event (none today) keeps a unique placeholder so the column can be required.
UPDATE "event_registrations" SET "uniqueId" = "id"::text WHERE "uniqueId" IS NULL;

ALTER TABLE "event_registrations" ALTER COLUMN "uniqueId" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "event_registrations_uniqueId_key" ON "event_registrations"("uniqueId");
