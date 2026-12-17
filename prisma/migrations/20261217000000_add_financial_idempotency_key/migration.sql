-- AlterTable: Persistent Database-Level Financial Idempotency Key
ALTER TABLE "financial_entries" ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(128);

-- CreateIndex: Guarantees atomic uniqueness per tenant even across concurrent requests and restarts
CREATE UNIQUE INDEX IF NOT EXISTS "financial_entries_organization_id_idempotency_key_key" ON "financial_entries"("organization_id", "idempotency_key");
