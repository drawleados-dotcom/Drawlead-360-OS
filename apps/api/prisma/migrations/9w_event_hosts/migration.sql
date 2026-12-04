-- BOSS Events hosts: names for numbers 1-10 (Config > Host management) and the host of each registration.
-- Additive. Empty hostNames = the built-in names.

-- AlterTable
ALTER TABLE "event_states" ADD COLUMN "hostNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "hostsLocked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "event_registrations" ADD COLUMN "hostNo" INTEGER;

-- Earlier registrations saved only the host's name.
UPDATE "event_registrations" r
SET "hostNo" = h."no"
FROM (VALUES (1, 'Anbarasan'), (2, 'Harini'), (3, 'Praveen'), (4, 'Nirmal'), (5, 'Harish'),
             (6, 'Bala Mani'), (7, 'Vinoth Kumar'), (8, 'Swathi'), (9, 'Santhosh')) AS h("no", "name")
WHERE r."eventKey" = 'boss-2026' AND r."source" = h."name";

-- CreateIndex
CREATE INDEX "event_registrations_eventKey_hostNo_idx" ON "event_registrations"("eventKey", "hostNo");
