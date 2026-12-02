-- Platform analytics: landing-page visits for the Super Admin dashboard.
-- New standalone table; no tenant data, no RLS (like "users").
CREATE TABLE "page_visits" (
    "id" UUID NOT NULL,
    "path" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "referrer" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "page_visits_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "page_visits_createdAt_idx" ON "page_visits"("createdAt");
CREATE INDEX "page_visits_visitorId_idx" ON "page_visits"("visitorId");
