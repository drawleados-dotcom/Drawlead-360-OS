-- Keep preview IDs and links unchanged; normalize existing registration numbers.
UPDATE "event_registrations"
SET "code" = split_part("code", '-', 1) || '-' || lpad("seq"::text, GREATEST(4, length("seq"::text)), '0')
WHERE "code" ~ '^(BOSS|DEMO)-[0-9]+$';
