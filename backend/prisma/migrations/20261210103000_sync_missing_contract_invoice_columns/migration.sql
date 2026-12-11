-- Safe additive sync for existing schema fields on contracts and invoices
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'invoice_type') THEN
    CREATE TYPE "invoice_type" AS ENUM ('DEPOSIT', 'PARTIAL', 'FULL');
  END IF;
END $$;

ALTER TYPE "quotation_status" ADD VALUE IF NOT EXISTS 'CANCELLED';

ALTER TABLE "contracts"
  ADD COLUMN IF NOT EXISTS "sourced_from_quotation_id" BIGINT;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "invoice_type" "invoice_type" NOT NULL DEFAULT 'FULL';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'contracts_sourced_from_quotation_id_fkey'
      AND table_name = 'contracts'
  ) THEN
    ALTER TABLE "contracts"
      ADD CONSTRAINT "contracts_sourced_from_quotation_id_fkey"
      FOREIGN KEY ("sourced_from_quotation_id") REFERENCES "quotations"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
