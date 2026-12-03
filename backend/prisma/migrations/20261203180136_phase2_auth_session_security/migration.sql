-- AlterTable
ALTER TABLE "users" ADD COLUMN     "must_change_password" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "token_version" INTEGER NOT NULL DEFAULT 1;

-- CreateTable
CREATE TABLE "revoked_tokens" (
    "id" BIGSERIAL NOT NULL,
    "jti" VARCHAR(64) NOT NULL,
    "user_id" BIGINT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "revoked_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "revoked_tokens_jti_key" ON "revoked_tokens"("jti");

-- CreateIndex
CREATE INDEX "idx_revoked_tokens_expires" ON "revoked_tokens"("expires_at");

-- CreateIndex
CREATE INDEX "idx_revoked_tokens_user" ON "revoked_tokens"("user_id");

-- AddForeignKey
ALTER TABLE "revoked_tokens" ADD CONSTRAINT "revoked_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Enforce positive token_version
ALTER TABLE "users" ADD CONSTRAINT "chk_users_token_version_positive" CHECK ("token_version" > 0);

-- Require the initial seeded ADMIN account (not yet logged in) to change its initial password
UPDATE "users"
SET "must_change_password" = true
WHERE "role" = 'ADMIN' AND "last_login_at" IS NULL;

