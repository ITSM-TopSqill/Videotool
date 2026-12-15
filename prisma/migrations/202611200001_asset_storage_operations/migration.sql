CREATE TYPE "asset_storage_operation_type" AS ENUM ('UPLOAD', 'REPLACEMENT', 'DELETION', 'ARCHIVE', 'RESTORE', 'RECONCILIATION');
CREATE TYPE "asset_storage_operation_status" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

CREATE TABLE "asset_storage_operations" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "operation_type" "asset_storage_operation_type" NOT NULL,
  "status" "asset_storage_operation_status" NOT NULL DEFAULT 'PENDING',
  "idempotency_key" TEXT NOT NULL,
  "asset_id" UUID,
  "version_group_id" UUID,
  "source_storage_key" TEXT,
  "destination_storage_key" TEXT,
  "expected_sha256" TEXT,
  "expected_bytes" BIGINT,
  "metadata" JSONB,
  "lease_owner" TEXT,
  "lease_expires_at" TIMESTAMP(3),
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 5,
  "next_attempt_at" TIMESTAMP(3),
  "safe_error_code" TEXT,
  "safe_error_summary" TEXT,
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "started_at" TIMESTAMP(3),
  "finished_at" TIMESTAMP(3),
  CONSTRAINT "asset_storage_operations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asset_storage_operations_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id") REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asset_storage_operations_attempts_check" CHECK ("attempt_count" >= 0 AND "max_attempts" BETWEEN 1 AND 20 AND "attempt_count" <= "max_attempts"),
  CONSTRAINT "asset_storage_operations_hash_check" CHECK ("expected_sha256" IS NULL OR "expected_sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "asset_storage_operations_error_length_check" CHECK ("safe_error_summary" IS NULL OR length("safe_error_summary") <= 240)
);
CREATE UNIQUE INDEX "asset_storage_operations_tenant_idempotency_key" ON "asset_storage_operations"("organization_id", "workspace_id", "idempotency_key");
CREATE INDEX "asset_storage_operations_claim_idx" ON "asset_storage_operations"("organization_id", "workspace_id", "status", "next_attempt_at", "lease_expires_at", "created_at");
CREATE INDEX "asset_storage_operations_asset_idx" ON "asset_storage_operations"("organization_id", "workspace_id", "asset_id", "created_at");

ALTER TABLE "asset_storage_operations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "asset_storage_operations" FORCE ROW LEVEL SECURITY;
CREATE POLICY "asset_storage_operations_member_access" ON "asset_storage_operations"
  FOR ALL USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "asset_storage_operations"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
  ) WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "asset_storage_operations"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
    AND EXISTS (SELECT 1 FROM "workspaces" w WHERE w."organization_id" = "asset_storage_operations"."organization_id" AND w."id" = "asset_storage_operations"."workspace_id")
  );
