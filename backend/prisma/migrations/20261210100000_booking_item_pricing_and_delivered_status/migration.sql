-- Safe additive migration for item-based post-session booking pricing, invoice snapshots, and DELIVERED status
ALTER TYPE "external_delivery_status" ADD VALUE IF NOT EXISTS 'DELIVERED';

ALTER TABLE "bookings"
  ADD COLUMN IF NOT EXISTS "item_quantity" INTEGER,
  ADD COLUMN IF NOT EXISTS "price_per_item" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "calculated_total" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "agreed_price" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "price_adjustment_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "price_confirmed_at" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "price_confirmed_by" BIGINT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'bookings_price_confirmed_by_fkey'
      AND table_name = 'bookings'
  ) THEN
    ALTER TABLE "bookings"
      ADD CONSTRAINT "bookings_price_confirmed_by_fkey"
      FOREIGN KEY ("price_confirmed_by") REFERENCES "users"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

ALTER TABLE "invoices"
  ADD COLUMN IF NOT EXISTS "item_quantity" INTEGER,
  ADD COLUMN IF NOT EXISTS "price_per_item" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "calculated_total" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "price_adjustment_reason" TEXT;
