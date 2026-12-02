-- Centralized platform Super Admin. All changes are additive.

-- Signup review (review only: never blocks sign-in).
CREATE TYPE "SignupReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
ALTER TABLE "users"
  ADD COLUMN "signupReview" "SignupReviewStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "signupReviewedAt" TIMESTAMP(3),
  ADD COLUMN "signupReviewedById" UUID,
  ADD COLUMN "signupReviewNote" TEXT;

-- Editable industry description.
ALTER TABLE "industries" ADD COLUMN "description" TEXT;

-- OS on/off switch.
ALTER TABLE "os_configurations" ADD COLUMN "isEnabled" BOOLEAN NOT NULL DEFAULT true;

-- Per-business OS version pin; existing businesses stay on what they run today.
ALTER TABLE "businesses" ADD COLUMN "osConfigVersion" INTEGER;
UPDATE "businesses" b
SET "osConfigVersion" = c."publishedVersion"
FROM "os_configurations" c
WHERE c."industryKey" = b."industryKey" AND c."publishedVersion" > 0;
