-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('ADMIN', 'PHOTOGRAPHER', 'CUSTOMER');

-- CreateEnum
CREATE TYPE "booking_type" AS ENUM ('STANDARD', 'CUSTOM');

-- CreateEnum
CREATE TYPE "booking_status" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED', 'AWAITING_QUOTATION', 'QUOTATION_SENT', 'QUOTATION_ACCEPTED', 'QUOTATION_REJECTED', 'AWAITING_CONTRACT', 'AWAITING_PAYMENT', 'PARTIALLY_PAID', 'CONFIRMED', 'IN_PROGRESS', 'AWAITING_CUSTOMER_REVIEW', 'REVISION_REQUESTED', 'READY_FOR_PUBLICATION', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "quotation_status" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "contract_status" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "invoice_status" AS ENUM ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID', 'OVERDUE');

-- CreateEnum
CREATE TYPE "payment_method" AS ENUM ('BANK_TRANSFER');

-- CreateEnum
CREATE TYPE "payment_status" AS ENUM ('PENDING_RECEIPT', 'UNDER_VERIFICATION', 'APPROVED', 'REJECTED', 'REQUEST_RESUBMISSION');

-- CreateEnum
CREATE TYPE "verification_decision" AS ENUM ('APPROVED', 'REJECTED', 'REQUEST_RESUBMISSION');

-- CreateEnum
CREATE TYPE "assignment_status" AS ENUM ('ASSIGNED', 'ACCEPTED', 'COMPLETED', 'REMOVED');

-- CreateEnum
CREATE TYPE "job_status" AS ENUM ('NOT_STARTED', 'SCHEDULED', 'IN_PROGRESS', 'EDITING', 'CUSTOMER_REVIEW', 'REVISION', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "asset_type" AS ENUM ('ORIGINAL', 'PREVIEW', 'FINAL', 'VIDEO');

-- CreateEnum
CREATE TYPE "selection_type" AS ENUM ('FAVORITE', 'FINAL_APPROVAL');

-- CreateEnum
CREATE TYPE "revision_status" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'DECLINED');

-- CreateEnum
CREATE TYPE "gallery_status" AS ENUM ('DRAFT', 'READY', 'PUBLISHED', 'ARCHIVED');

-- CreateTable
CREATE TABLE "users" (
    "id" BIGSERIAL NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(190) NOT NULL,
    "phone" VARCHAR(30),
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "user_role" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "email_verified_at" TIMESTAMPTZ(6),
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_profiles" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "address" VARCHAR(255),
    "preferred_contact_method" VARCHAR(30),
    "profile_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "customer_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photographer_profiles" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "specialization" VARCHAR(150),
    "bio" TEXT,
    "availability_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "photographer_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_settings" (
    "id" BIGSERIAL NOT NULL,
    "studio_name" VARCHAR(150) NOT NULL DEFAULT 'Deva Photography Studio',
    "deposit_percentage" DECIMAL(5,2) NOT NULL DEFAULT 30.00,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'ETB',
    "max_receipt_size_mb" INTEGER NOT NULL DEFAULT 10,
    "accepted_receipt_formats" TEXT[] DEFAULT ARRAY['JPG', 'PNG', 'PDF']::TEXT[],
    "included_revision_rounds" INTEGER NOT NULL DEFAULT 2,
    "payment_review_target_hours" INTEGER NOT NULL DEFAULT 24,
    "updated_by" BIGINT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "services" (
    "id" BIGSERIAL NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "base_price" DECIMAL(12,2),
    "duration_minutes" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_packages" (
    "id" BIGSERIAL NOT NULL,
    "service_id" BIGINT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "price" DECIMAL(12,2) NOT NULL,
    "included_photos" INTEGER,
    "duration_minutes" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "service_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bookings" (
    "id" BIGSERIAL NOT NULL,
    "booking_number" VARCHAR(40) NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "service_id" BIGINT NOT NULL,
    "package_id" BIGINT,
    "requested_date" DATE NOT NULL,
    "requested_start_time" TIME(6),
    "location" VARCHAR(255),
    "customer_requirements" TEXT,
    "booking_type" "booking_type" NOT NULL DEFAULT 'STANDARD',
    "status" "booking_status" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "admin_decision_by" BIGINT,
    "admin_decision_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "reschedule_cancel_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotations" (
    "id" BIGSERIAL NOT NULL,
    "booking_id" BIGINT NOT NULL,
    "quotation_number" VARCHAR(40) NOT NULL,
    "version_number" INTEGER NOT NULL DEFAULT 1,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'ETB',
    "terms" TEXT,
    "status" "quotation_status" NOT NULL DEFAULT 'DRAFT',
    "valid_until" DATE,
    "prepared_by" BIGINT NOT NULL,
    "responded_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "quotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_items" (
    "id" BIGSERIAL NOT NULL,
    "quotation_id" BIGINT NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "line_total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "quotation_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contracts" (
    "id" BIGSERIAL NOT NULL,
    "booking_id" BIGINT NOT NULL,
    "contract_number" VARCHAR(40) NOT NULL,
    "contract_text" TEXT NOT NULL,
    "status" "contract_status" NOT NULL DEFAULT 'DRAFT',
    "accepted_by_customer_at" TIMESTAMPTZ(6),
    "created_by" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "contracts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" BIGSERIAL NOT NULL,
    "booking_id" BIGINT NOT NULL,
    "invoice_number" VARCHAR(60) NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "total_amount" DECIMAL(12,2) NOT NULL,
    "amount_paid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "balance_due" DECIMAL(12,2) NOT NULL,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'ETB',
    "due_date" DATE,
    "status" "invoice_status" NOT NULL DEFAULT 'DRAFT',
    "issued_by" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "studio_bank_accounts" (
    "id" BIGSERIAL NOT NULL,
    "bank_name" VARCHAR(120) NOT NULL,
    "account_holder" VARCHAR(180) NOT NULL,
    "account_number" VARCHAR(80) NOT NULL,
    "branch_name" VARCHAR(120),
    "instructions" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "studio_bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" BIGSERIAL NOT NULL,
    "invoice_id" BIGINT NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'ETB',
    "payment_method" "payment_method" NOT NULL DEFAULT 'BANK_TRANSFER',
    "bank_name" VARCHAR(120) NOT NULL,
    "transaction_reference" VARCHAR(120) NOT NULL,
    "transfer_date" DATE NOT NULL,
    "status" "payment_status" NOT NULL DEFAULT 'PENDING_RECEIPT',
    "submitted_at" TIMESTAMPTZ(6),
    "verified_by" BIGINT,
    "verified_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_receipts" (
    "id" BIGSERIAL NOT NULL,
    "payment_id" BIGINT NOT NULL,
    "file_path" VARCHAR(500) NOT NULL,
    "original_filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "file_hash" CHAR(64),
    "uploaded_by" BIGINT NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "is_current" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "payment_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_verification_events" (
    "id" BIGSERIAL NOT NULL,
    "payment_id" BIGINT NOT NULL,
    "admin_user_id" BIGINT NOT NULL,
    "decision" "verification_decision" NOT NULL,
    "notes" TEXT,
    "bank_checked" BOOLEAN NOT NULL DEFAULT false,
    "event_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_verification_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photography_jobs" (
    "id" BIGSERIAL NOT NULL,
    "booking_id" BIGINT NOT NULL,
    "job_number" VARCHAR(40) NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6),
    "status" "job_status" NOT NULL DEFAULT 'NOT_STARTED',
    "shoot_notes" TEXT,
    "created_by" BIGINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "photography_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_assignments" (
    "id" BIGSERIAL NOT NULL,
    "job_id" BIGINT NOT NULL,
    "photographer_id" BIGINT NOT NULL,
    "assigned_by" BIGINT NOT NULL,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assignment_status" "assignment_status" NOT NULL DEFAULT 'ASSIGNED',

    CONSTRAINT "job_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "galleries" (
    "id" BIGSERIAL NOT NULL,
    "job_id" BIGINT NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "status" "gallery_status" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMPTZ(6),
    "published_by" BIGINT,
    "access_token_hash" CHAR(64),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "galleries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photo_assets" (
    "id" BIGSERIAL NOT NULL,
    "job_id" BIGINT NOT NULL,
    "gallery_id" BIGINT,
    "uploaded_by" BIGINT NOT NULL,
    "asset_type" "asset_type" NOT NULL,
    "file_path" VARCHAR(500) NOT NULL,
    "original_filename" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "caption" VARCHAR(255),
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "photo_selections" (
    "id" BIGSERIAL NOT NULL,
    "photo_asset_id" BIGINT NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "selection_type" "selection_type" NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_selections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revision_requests" (
    "id" BIGSERIAL NOT NULL,
    "photo_asset_id" BIGINT NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "round_number" INTEGER NOT NULL DEFAULT 1,
    "description" TEXT NOT NULL,
    "status" "revision_status" NOT NULL DEFAULT 'OPEN',
    "handled_by" BIGINT,
    "resolved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "revision_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback" (
    "id" BIGSERIAL NOT NULL,
    "booking_id" BIGINT NOT NULL,
    "customer_id" BIGINT NOT NULL,
    "rating" SMALLINT NOT NULL,
    "comment" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "message" TEXT NOT NULL,
    "type" VARCHAR(50) NOT NULL,
    "related_entity_type" VARCHAR(50),
    "related_entity_id" BIGINT,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT,
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(80) NOT NULL,
    "entity_id" BIGINT,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(45),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" BIGSERIAL NOT NULL,
    "category" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency_code" CHAR(3) NOT NULL DEFAULT 'ETB',
    "expense_date" DATE NOT NULL,
    "recorded_by" BIGINT NOT NULL,
    "receipt_file_path" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "idx_users_role_active" ON "users"("role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "customer_profiles_user_id_key" ON "customer_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "photographer_profiles_user_id_key" ON "photographer_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_password_reset_user" ON "password_reset_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "idx_packages_service" ON "service_packages"("service_id");

-- CreateIndex
CREATE UNIQUE INDEX "bookings_booking_number_key" ON "bookings"("booking_number");

-- CreateIndex
CREATE INDEX "idx_bookings_customer_status" ON "bookings"("customer_id", "status");

-- CreateIndex
CREATE INDEX "idx_bookings_schedule" ON "bookings"("requested_date");

-- CreateIndex
CREATE UNIQUE INDEX "quotations_quotation_number_key" ON "quotations"("quotation_number");

-- CreateIndex
CREATE INDEX "idx_quotations_booking_status" ON "quotations"("booking_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_quotation_booking_version" ON "quotations"("booking_id", "version_number");

-- CreateIndex
CREATE INDEX "idx_quotation_items_quotation" ON "quotation_items"("quotation_id");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_booking_id_key" ON "contracts"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "contracts_contract_number_key" ON "contracts"("contract_number");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoice_number_key" ON "invoices"("invoice_number");

-- CreateIndex
CREATE INDEX "idx_invoices_booking" ON "invoices"("booking_id");

-- CreateIndex
CREATE INDEX "idx_payments_invoice_status" ON "payments"("invoice_id", "status");

-- CreateIndex
CREATE INDEX "idx_payments_customer_status" ON "payments"("customer_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_payment_bank_reference" ON "payments"("bank_name", "transaction_reference");

-- CreateIndex
CREATE INDEX "idx_receipts_payment" ON "payment_receipts"("payment_id");

-- CreateIndex
CREATE INDEX "idx_receipts_file_hash" ON "payment_receipts"("file_hash");

-- CreateIndex
CREATE INDEX "idx_verification_payment" ON "payment_verification_events"("payment_id", "event_at");

-- CreateIndex
CREATE UNIQUE INDEX "photography_jobs_booking_id_key" ON "photography_jobs"("booking_id");

-- CreateIndex
CREATE UNIQUE INDEX "photography_jobs_job_number_key" ON "photography_jobs"("job_number");

-- CreateIndex
CREATE INDEX "idx_job_assignments_photographer" ON "job_assignments"("photographer_id", "assignment_status");

-- CreateIndex
CREATE UNIQUE INDEX "uq_job_assignment" ON "job_assignments"("job_id", "photographer_id");

-- CreateIndex
CREATE UNIQUE INDEX "galleries_job_id_key" ON "galleries"("job_id");

-- CreateIndex
CREATE UNIQUE INDEX "galleries_access_token_hash_key" ON "galleries"("access_token_hash");

-- CreateIndex
CREATE INDEX "idx_galleries_customer_status" ON "galleries"("customer_id", "status");

-- CreateIndex
CREATE INDEX "idx_photo_assets_job_type" ON "photo_assets"("job_id", "asset_type");

-- CreateIndex
CREATE INDEX "idx_photo_assets_gallery" ON "photo_assets"("gallery_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_photo_selection" ON "photo_selections"("photo_asset_id", "customer_id", "selection_type");

-- CreateIndex
CREATE INDEX "idx_revision_requests_asset_status" ON "revision_requests"("photo_asset_id", "status");

-- CreateIndex
CREATE INDEX "idx_revision_requests_customer" ON "revision_requests"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_booking_id_key" ON "feedback"("booking_id");

-- CreateIndex
CREATE INDEX "idx_notifications_user_read" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "idx_audit_logs_user_time" ON "audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_expenses_date_category" ON "expenses"("expense_date", "category");

-- AddForeignKey
ALTER TABLE "customer_profiles" ADD CONSTRAINT "customer_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photographer_profiles" ADD CONSTRAINT "photographer_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "studio_settings" ADD CONSTRAINT "studio_settings_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_packages" ADD CONSTRAINT "service_packages_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_package_id_fkey" FOREIGN KEY ("package_id") REFERENCES "service_packages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_admin_decision_by_fkey" FOREIGN KEY ("admin_decision_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_prepared_by_fkey" FOREIGN KEY ("prepared_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_items" ADD CONSTRAINT "quotation_items_quotation_id_fkey" FOREIGN KEY ("quotation_id") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contracts" ADD CONSTRAINT "contracts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_issued_by_fkey" FOREIGN KEY ("issued_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_receipts" ADD CONSTRAINT "payment_receipts_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_verification_events" ADD CONSTRAINT "payment_verification_events_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_verification_events" ADD CONSTRAINT "payment_verification_events_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photography_jobs" ADD CONSTRAINT "photography_jobs_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photography_jobs" ADD CONSTRAINT "photography_jobs_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_assignments" ADD CONSTRAINT "job_assignments_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "photography_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_assignments" ADD CONSTRAINT "job_assignments_photographer_id_fkey" FOREIGN KEY ("photographer_id") REFERENCES "photographer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_assignments" ADD CONSTRAINT "job_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "photography_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_assets" ADD CONSTRAINT "photo_assets_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "photography_jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_assets" ADD CONSTRAINT "photo_assets_gallery_id_fkey" FOREIGN KEY ("gallery_id") REFERENCES "galleries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_assets" ADD CONSTRAINT "photo_assets_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_selections" ADD CONSTRAINT "photo_selections_photo_asset_id_fkey" FOREIGN KEY ("photo_asset_id") REFERENCES "photo_assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photo_selections" ADD CONSTRAINT "photo_selections_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision_requests" ADD CONSTRAINT "revision_requests_photo_asset_id_fkey" FOREIGN KEY ("photo_asset_id") REFERENCES "photo_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision_requests" ADD CONSTRAINT "revision_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revision_requests" ADD CONSTRAINT "revision_requests_handled_by_fkey" FOREIGN KEY ("handled_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customer_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────
--  PostgreSQL 19 Partial Unique Index & CHECK Constraints
-- ─────────────────────────────────────────────────────────────────────────────

-- Enforce at most ONE active photographer assignment ('ASSIGNED' or 'ACCEPTED') per job
CREATE UNIQUE INDEX "uq_one_active_photographer_per_job"
ON "job_assignments" ("job_id")
WHERE "assignment_status" IN ('ASSIGNED', 'ACCEPTED');

-- Studio settings bounds
ALTER TABLE "studio_settings"
  ADD CONSTRAINT "chk_studio_settings_deposit_pct" CHECK ("deposit_percentage" >= 0 AND "deposit_percentage" <= 100),
  ADD CONSTRAINT "chk_studio_settings_max_receipt_mb" CHECK ("max_receipt_size_mb" > 0),
  ADD CONSTRAINT "chk_studio_settings_revision_rounds" CHECK ("included_revision_rounds" >= 0),
  ADD CONSTRAINT "chk_studio_settings_review_hours" CHECK ("payment_review_target_hours" > 0);

-- Financial & numeric integrity checks
ALTER TABLE "service_packages"
  ADD CONSTRAINT "chk_service_packages_price" CHECK ("price" >= 0);

ALTER TABLE "quotations"
  ADD CONSTRAINT "chk_quotations_amounts" CHECK ("subtotal" >= 0 AND "discount_amount" >= 0 AND "tax_amount" >= 0 AND "total_amount" >= 0);

ALTER TABLE "quotation_items"
  ADD CONSTRAINT "chk_quotation_items_values" CHECK ("quantity" > 0 AND "unit_price" >= 0 AND "line_total" >= 0);

ALTER TABLE "invoices"
  ADD CONSTRAINT "chk_invoices_amounts" CHECK ("subtotal" >= 0 AND "discount_amount" >= 0 AND "tax_amount" >= 0 AND "total_amount" >= 0 AND "amount_paid" >= 0 AND "balance_due" >= 0);

ALTER TABLE "payments"
  ADD CONSTRAINT "chk_payments_amount_positive" CHECK ("amount" > 0);

ALTER TABLE "payment_receipts"
  ADD CONSTRAINT "chk_payment_receipts_size_positive" CHECK ("file_size_bytes" > 0);

ALTER TABLE "photo_assets"
  ADD CONSTRAINT "chk_photo_assets_size_positive" CHECK ("file_size_bytes" > 0);

ALTER TABLE "revision_requests"
  ADD CONSTRAINT "chk_revision_requests_round_positive" CHECK ("round_number" > 0);

ALTER TABLE "feedback"
  ADD CONSTRAINT "chk_feedback_rating_range" CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "expenses"
  ADD CONSTRAINT "chk_expenses_amount_positive" CHECK ("amount" > 0);

