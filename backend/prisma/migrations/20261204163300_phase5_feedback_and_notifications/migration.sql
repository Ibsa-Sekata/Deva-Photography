-- AlterTable
ALTER TABLE "feedback" ADD COLUMN     "admin_response" TEXT,
ADD COLUMN     "is_hidden" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "moderated_at" TIMESTAMPTZ(6),
ADD COLUMN     "moderated_by" BIGINT,
ADD COLUMN     "moderation_reason" TEXT,
ADD COLUMN     "responded_at" TIMESTAMPTZ(6),
ADD COLUMN     "reviewed_at" TIMESTAMPTZ(6),
ADD COLUMN     "reviewed_by" BIGINT,
ADD COLUMN     "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "event_key" VARCHAR(160);

-- CreateIndex
CREATE INDEX "idx_feedback_rating_created" ON "feedback"("rating", "created_at");

-- CreateIndex
CREATE INDEX "idx_feedback_moderation" ON "feedback"("is_hidden", "reviewed_at");

-- CreateIndex
CREATE UNIQUE INDEX "uq_notifications_user_event" ON "notifications"("user_id", "event_key");

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback" ADD CONSTRAINT "feedback_moderated_by_fkey" FOREIGN KEY ("moderated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
