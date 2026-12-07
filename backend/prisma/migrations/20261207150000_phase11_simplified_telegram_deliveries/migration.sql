-- CreateEnum
CREATE TYPE "delivery_channel" AS ENUM ('TELEGRAM', 'WHATSAPP', 'INSTAGRAM', 'FACEBOOK', 'OTHER');

-- CreateEnum
CREATE TYPE "external_delivery_status" AS ENUM ('READY', 'SENT', 'CUSTOMER_CONFIRMED', 'FAILED', 'RETRYING');

-- CreateEnum
CREATE TYPE "statement_status" AS ENUM ('ISSUED', 'SUPERSEDED');

-- AlterTable users (allow phone-first customers without email; enforce unique phone without inventing fake phones)
ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL;
UPDATE "users" SET "phone" = NULL WHERE "phone" IS NOT NULL AND BTRIM("phone") = '';
UPDATE "users" AS u
SET "phone" = NULL
WHERE u."phone" IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM "users" AS keeper
    WHERE keeper."phone" = u."phone"
      AND keeper."id" <> u."id"
      AND (
        (u."role" = 'PHOTOGRAPHER' AND keeper."role" <> 'PHOTOGRAPHER')
        OR (u."role" = keeper."role" AND keeper."id" < u."id")
        OR (keeper."is_active" = true AND u."is_active" = false)
      )
  );
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- AlterTable customer_profiles (add Telegram username stored without @; case-insensitive uniqueness)
ALTER TABLE "customer_profiles" ADD COLUMN "telegram_username" VARCHAR(64);
CREATE UNIQUE INDEX "customer_profiles_telegram_username_key" ON "customer_profiles"("telegram_username");
CREATE UNIQUE INDEX "uq_customer_profiles_telegram_ci" ON "customer_profiles"(LOWER("telegram_username"));

-- AlterTable studio_settings (add contact details and appointment calendar configuration)
ALTER TABLE "studio_settings"
ADD COLUMN "studio_phone" VARCHAR(30),
ADD COLUMN "studio_email" VARCHAR(190),
ADD COLUMN "studio_address" VARCHAR(255),
ADD COLUMN "working_days" INTEGER[] NOT NULL DEFAULT ARRAY[1, 2, 3, 4, 5, 6]::INTEGER[],
ADD COLUMN "work_start_time" VARCHAR(5) NOT NULL DEFAULT '09:00',
ADD COLUMN "work_end_time" VARCHAR(5) NOT NULL DEFAULT '18:00',
ADD COLUMN "default_appointment_duration_minutes" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN "max_concurrent_bookings" INTEGER NOT NULL DEFAULT 1;

-- CreateTable studio_blocked_dates
CREATE TABLE "studio_blocked_dates" (
  "id" BIGSERIAL NOT NULL,
  "blocked_date" DATE NOT NULL,
  "reason" VARCHAR(255),
  "created_by" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "studio_blocked_dates_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "studio_blocked_dates_blocked_date_key" ON "studio_blocked_dates"("blocked_date");
ALTER TABLE "studio_blocked_dates" ADD CONSTRAINT "studio_blocked_dates_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable bookings (appointment duration, internal notes, alternative date proposal)
ALTER TABLE "bookings"
ADD COLUMN "duration_minutes" INTEGER,
ADD COLUMN "internal_notes" TEXT,
ADD COLUMN "proposed_date" DATE,
ADD COLUMN "proposed_start_time" TIME(6),
ADD COLUMN "proposal_notes" TEXT,
ADD COLUMN "proposed_by" BIGINT,
ADD COLUMN "proposed_at" TIMESTAMPTZ(6);

ALTER TABLE "bookings" ADD CONSTRAINT "bookings_proposed_by_fkey" FOREIGN KEY ("proposed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable booking_statements
CREATE TABLE "booking_statements" (
  "id" BIGSERIAL NOT NULL,
  "booking_id" BIGINT NOT NULL,
  "statement_number" VARCHAR(60) NOT NULL,
  "agreed_amount" DECIMAL(12,2) NOT NULL,
  "deposit_required" DECIMAL(12,2) NOT NULL,
  "paid_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "remaining_balance" DECIMAL(12,2) NOT NULL,
  "currency_code" CHAR(3) NOT NULL DEFAULT 'ETB',
  "terms" TEXT,
  "notes" TEXT,
  "status" "statement_status" NOT NULL DEFAULT 'ISSUED',
  "issued_by" BIGINT NOT NULL,
  "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "booking_statements_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "booking_statements_statement_number_key" ON "booking_statements"("statement_number");
CREATE INDEX "idx_booking_statements_booking" ON "booking_statements"("booking_id", "status");
ALTER TABLE "booking_statements" ADD CONSTRAINT "booking_statements_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "booking_statements" ADD CONSTRAINT "booking_statements_issued_by_fkey" FOREIGN KEY ("issued_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateTable external_deliveries
CREATE TABLE "external_deliveries" (
  "id" BIGSERIAL NOT NULL,
  "booking_id" BIGINT NOT NULL,
  "customer_id" BIGINT NOT NULL,
  "channel" "delivery_channel" NOT NULL DEFAULT 'TELEGRAM',
  "status" "external_delivery_status" NOT NULL DEFAULT 'READY',
  "delivered_at" TIMESTAMPTZ(6),
  "delivery_notes" TEXT,
  "failure_reason" TEXT,
  "customer_confirmed_at" TIMESTAMPTZ(6),
  "customer_feedback_notes" TEXT,
  "recorded_by" BIGINT NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "external_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "external_deliveries_booking_id_key" ON "external_deliveries"("booking_id");
CREATE INDEX "idx_external_deliveries_customer_status" ON "external_deliveries"("customer_id", "status");
CREATE INDEX "idx_external_deliveries_status" ON "external_deliveries"("status", "delivered_at");
ALTER TABLE "external_deliveries" ADD CONSTRAINT "external_deliveries_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "external_deliveries" ADD CONSTRAINT "external_deliveries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "external_deliveries" ADD CONSTRAINT "external_deliveries_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
