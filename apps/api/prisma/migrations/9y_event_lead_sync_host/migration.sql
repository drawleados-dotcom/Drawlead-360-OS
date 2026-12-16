-- BOSS events: leads now carry the registering host (registered_host, host_no).
-- Mark the registrations already sent as unsent, so the automatic lead sync
-- sends them once more and Drawlead OS fills in each lead's host. Drawlead OS
-- matches leads by phone, so a resend updates the lead instead of adding one.
UPDATE "event_registrations"
SET "leadSyncStatus" = NULL
WHERE "isDemo" = false AND "leadSyncStatus" = 'SENT';
