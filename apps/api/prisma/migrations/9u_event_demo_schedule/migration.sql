-- BOSS Events: a scheduled go-live. Registrations made before it are demo
-- (numbered DEMO-001…, listed in Demo User's); from it on they are real (BOSS-001…).

-- AlterTable
ALTER TABLE "event_states" ADD COLUMN "lastDemoSeq" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "goLiveAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "event_registrations" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;

-- Demo and real registrations each number from 1.
DROP INDEX "event_registrations_eventKey_seq_key";
CREATE UNIQUE INDEX "event_registrations_eventKey_isDemo_seq_key" ON "event_registrations"("eventKey", "isDemo", "seq");

-- The first two registrations were tests: move them to Demo User's. Any later one stays real.
UPDATE "event_registrations"
SET "isDemo" = true,
    "code" = 'DEMO-' || lpad("seq"::text, 3, '0')
WHERE "eventKey" = 'boss-2026' AND "seq" <= 2;

-- Real numbering continues after the last real registration (BOSS-001 when there is none).
UPDATE "event_states" s
SET "lastDemoSeq" = COALESCE((SELECT MAX("seq") FROM "event_registrations" r WHERE r."eventKey" = s."eventKey" AND r."isDemo"), 0),
    "lastSeq" = COALESCE((SELECT MAX("seq") FROM "event_registrations" r WHERE r."eventKey" = s."eventKey" AND NOT r."isDemo"), 0)
WHERE s."eventKey" = 'boss-2026';
