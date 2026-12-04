-- CreateEnum
CREATE TYPE "expense_status" AS ENUM ('ACTIVE', 'VOIDED');

-- AlterTable
ALTER TABLE "expenses" ADD COLUMN     "payment_method" VARCHAR(50) NOT NULL DEFAULT 'CASH',
ADD COLUMN     "receipt_mime_type" VARCHAR(100),
ADD COLUMN     "receipt_original_filename" VARCHAR(255),
ADD COLUMN     "reference_number" VARCHAR(120),
ADD COLUMN     "status" "expense_status" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "title" VARCHAR(180) NOT NULL DEFAULT '',
ADD COLUMN     "vendor" VARCHAR(160),
ADD COLUMN     "void_reason" TEXT,
ADD COLUMN     "voided_at" TIMESTAMPTZ(6),
ADD COLUMN     "voided_by" BIGINT;

-- CreateIndex
CREATE INDEX "idx_expenses_status_date" ON "expenses"("status", "expense_date");

-- CreateIndex
CREATE INDEX "idx_expenses_payment_method" ON "expenses"("payment_method");

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_voided_by_fkey" FOREIGN KEY ("voided_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
