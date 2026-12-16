-- BOSS Events: editable WhatsApp login message (null = built-in default). Additive.
ALTER TABLE "event_states" ADD COLUMN "loginMessage" TEXT;
