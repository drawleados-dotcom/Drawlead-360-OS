-- BNI BOSS 2026: unique ids take the full year ("boss26-4821" -> "boss2026-4821").
-- The 4 digits are kept, so links already sent still open (the API maps "boss26-" to "boss2026-").
UPDATE "event_registrations"
SET "uniqueId" = 'boss2026-' || substring("uniqueId" from 8),
    "previewPath" = '/event/boss2026-' || substring("uniqueId" from 8)
WHERE "eventKey" = 'boss-2026' AND "uniqueId" ~ '^boss26-[1-9][0-9]{3}$';
