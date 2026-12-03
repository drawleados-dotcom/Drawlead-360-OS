-- BNI BOSS 2026: editable registration page URL (/event/{slug}). Additive.

-- AlterTable
ALTER TABLE "event_states" ADD COLUMN     "registrationSlug" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "event_states_registrationSlug_key" ON "event_states"("registrationSlug");

