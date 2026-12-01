-- Documents, Contracts & Records: expiry date (contracts, licences, IDs).
-- Additive and nullable: existing documents are unaffected.
ALTER TABLE "cs_documents" ADD COLUMN "expiresOn" DATE;

CREATE INDEX "cs_documents_businessId_expiresOn_idx" ON "cs_documents"("businessId", "expiresOn");
