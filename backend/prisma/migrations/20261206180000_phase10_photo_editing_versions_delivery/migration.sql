-- CreateEnum
CREATE TYPE "photo_stage" AS ENUM (
  'ORIGINAL_UPLOADED',
  'EDITING_IN_PROGRESS',
  'EDITED_UPLOADED',
  'ADMIN_REVIEW',
  'CUSTOMER_REVIEW',
  'REVISION_REQUESTED',
  'FINAL_APPROVED',
  'DELIVERED'
);

-- CreateEnum
CREATE TYPE "photo_review_status" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable studio_settings
ALTER TABLE "studio_settings"
ADD COLUMN "max_photo_size_mb" INTEGER NOT NULL DEFAULT 50;

-- AlterTable galleries
ALTER TABLE "galleries"
ADD COLUMN "delivered_at" TIMESTAMPTZ(6),
ADD COLUMN "delivered_by" BIGINT,
ADD COLUMN "delivery_notes" TEXT;

-- AlterTable photo_assets (preserve existing rows cleanly)
ALTER TABLE "photo_assets"
ADD COLUMN "stage" "photo_stage" NOT NULL DEFAULT 'ORIGINAL_UPLOADED',
ADD COLUMN "review_status" "photo_review_status" NOT NULL DEFAULT 'PENDING',
ADD COLUMN "review_notes" TEXT,
ADD COLUMN "reviewed_by" BIGINT,
ADD COLUMN "reviewed_at" TIMESTAMPTZ(6),
ADD COLUMN "file_hash" CHAR(64),
ADD COLUMN "width" INTEGER,
ADD COLUMN "height" INTEGER,
ADD COLUMN "category" VARCHAR(80),
ADD COLUMN "current_version_number" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "parent_asset_id" BIGINT,
ADD COLUMN "revision_request_id" BIGINT,
ADD COLUMN "delivered_at" TIMESTAMPTZ(6);

-- Backfill stage and review_status safely for any pre-existing photo_assets
UPDATE "photo_assets"
SET "stage" = CASE
    WHEN "asset_type" = 'FINAL' AND "is_published" = true THEN 'FINAL_APPROVED'::"photo_stage"
    WHEN "asset_type" = 'FINAL' THEN 'EDITED_UPLOADED'::"photo_stage"
    WHEN "asset_type" = 'PREVIEW' AND "is_published" = true THEN 'CUSTOMER_REVIEW'::"photo_stage"
    WHEN "asset_type" = 'PREVIEW' THEN 'EDITED_UPLOADED'::"photo_stage"
    ELSE 'ORIGINAL_UPLOADED'::"photo_stage"
  END,
  "review_status" = CASE
    WHEN "is_published" = true THEN 'APPROVED'::"photo_review_status"
    ELSE 'PENDING'::"photo_review_status"
  END;

-- CreateTable photo_versions
CREATE TABLE "photo_versions" (
  "id" BIGSERIAL NOT NULL,
  "photo_asset_id" BIGINT NOT NULL,
  "version_number" INTEGER NOT NULL,
  "asset_type" "asset_type" NOT NULL,
  "stage" "photo_stage" NOT NULL DEFAULT 'EDITED_UPLOADED',
  "review_status" "photo_review_status" NOT NULL DEFAULT 'PENDING',
  "file_path" VARCHAR(500) NOT NULL,
  "original_filename" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "file_size_bytes" BIGINT NOT NULL,
  "file_hash" CHAR(64),
  "width" INTEGER,
  "height" INTEGER,
  "editing_notes" TEXT,
  "review_notes" TEXT,
  "uploaded_by" BIGINT NOT NULL,
  "reviewed_by" BIGINT,
  "reviewed_at" TIMESTAMPTZ(6),
  "revision_request_id" BIGINT,
  "is_current" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "photo_versions_pkey" PRIMARY KEY ("id")
);

-- Seed initial version 1 records for existing photo_assets
INSERT INTO "photo_versions" (
  "photo_asset_id",
  "version_number",
  "asset_type",
  "stage",
  "review_status",
  "file_path",
  "original_filename",
  "mime_type",
  "file_size_bytes",
  "editing_notes",
  "uploaded_by",
  "is_current",
  "created_at"
)
SELECT
  "id",
  1,
  "asset_type",
  "stage",
  "review_status",
  "file_path",
  "original_filename",
  "mime_type",
  "file_size_bytes",
  "caption",
  "uploaded_by",
  true,
  "uploaded_at"
FROM "photo_assets";

-- CreateIndex
CREATE INDEX "idx_photo_assets_job_stage" ON "photo_assets"("job_id", "stage");
CREATE INDEX "idx_photo_assets_parent" ON "photo_assets"("parent_asset_id");
CREATE UNIQUE INDEX "uq_photo_version_number" ON "photo_versions"("photo_asset_id", "version_number");
CREATE INDEX "idx_photo_versions_current" ON "photo_versions"("photo_asset_id", "is_current");
CREATE INDEX "idx_photo_versions_revision" ON "photo_versions"("revision_request_id");

-- AddForeignKey
ALTER TABLE "galleries" ADD CONSTRAINT "galleries_delivered_by_fkey" FOREIGN KEY ("delivered_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "photo_assets" ADD CONSTRAINT "photo_assets_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "photo_assets" ADD CONSTRAINT "photo_assets_parent_asset_id_fkey" FOREIGN KEY ("parent_asset_id") REFERENCES "photo_assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "photo_versions" ADD CONSTRAINT "photo_versions_photo_asset_id_fkey" FOREIGN KEY ("photo_asset_id") REFERENCES "photo_assets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "photo_versions" ADD CONSTRAINT "photo_versions_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "photo_versions" ADD CONSTRAINT "photo_versions_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "photo_versions" ADD CONSTRAINT "photo_versions_revision_request_id_fkey" FOREIGN KEY ("revision_request_id") REFERENCES "revision_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
