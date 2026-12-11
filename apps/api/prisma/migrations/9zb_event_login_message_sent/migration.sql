-- BOSS Events: Super Admin ticks when the login message was sent by hand. Additive.
ALTER TABLE "event_registrations" ADD COLUMN "loginMessageSentAt" TIMESTAMP(3);
