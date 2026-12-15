CREATE TABLE "image_generation_jobs" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "creative_design_id" UUID NOT NULL,
  "requested_by_user_id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "provider_id" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "source_asset_id" UUID,
  "width" INTEGER NOT NULL,
  "height" INTEGER NOT NULL,
  "variation_count" INTEGER NOT NULL DEFAULT 1,
  "completed_count" INTEGER NOT NULL DEFAULT 0,
  "output_asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "progress" INTEGER NOT NULL DEFAULT 0,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "error_summary" TEXT,
  "worker_lease_token" TEXT,
  "worker_lease_expires_at" TIMESTAMP(3),
  "next_attempt_at" TIMESTAMP(3),
  "started_at" TIMESTAMP(3),
  "finished_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "image_generation_jobs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "image_generation_jobs_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
    REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "image_generation_jobs_creative_fkey" FOREIGN KEY ("organization_id", "workspace_id", "creative_design_id")
    REFERENCES "creative_designs"("organization_id", "workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "image_generation_jobs_mode_check" CHECK ("mode" IN ('text-to-image', 'image-to-image', 'reference-to-design', 'product-marketing')),
  CONSTRAINT "image_generation_jobs_dimensions_check" CHECK ("width" BETWEEN 256 AND 4096 AND "height" BETWEEN 256 AND 4096),
  CONSTRAINT "image_generation_jobs_variations_check" CHECK ("variation_count" BETWEEN 1 AND 4 AND "completed_count" BETWEEN 0 AND "variation_count"),
  CONSTRAINT "image_generation_jobs_progress_check" CHECK ("progress" BETWEEN 0 AND 100),
  CONSTRAINT "image_generation_jobs_attempts_check" CHECK ("attempt_count" BETWEEN 0 AND "max_attempts" AND "max_attempts" BETWEEN 1 AND 5),
  CONSTRAINT "image_generation_jobs_status_check" CHECK ("status" IN ('QUEUED', 'PROCESSING', 'RETRY_WAIT', 'SUCCEEDED', 'FAILED'))
);

CREATE UNIQUE INDEX "image_generation_jobs_organization_id_workspace_id_id_key"
  ON "image_generation_jobs"("organization_id", "workspace_id", "id");
CREATE UNIQUE INDEX "image_generation_jobs_idempotency_key_key"
  ON "image_generation_jobs"("organization_id", "workspace_id", "idempotency_key");
CREATE INDEX "image_generation_jobs_workspace_creative_created_idx"
  ON "image_generation_jobs"("organization_id", "workspace_id", "creative_design_id", "created_at");
CREATE INDEX "image_generation_jobs_queue_idx"
  ON "image_generation_jobs"("status", "next_attempt_at", "worker_lease_expires_at", "created_at");

ALTER TABLE "image_generation_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "image_generation_jobs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "image_generation_jobs_member_access" ON "image_generation_jobs"
  FOR ALL USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "image_generation_jobs"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
  )
  WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "image_generation_jobs"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
    AND EXISTS (SELECT 1 FROM "workspaces" w WHERE w."organization_id" = "image_generation_jobs"."organization_id" AND w."id" = "image_generation_jobs"."workspace_id")
    AND EXISTS (SELECT 1 FROM "creative_designs" c WHERE c."organization_id" = "image_generation_jobs"."organization_id" AND c."workspace_id" = "image_generation_jobs"."workspace_id" AND c."id" = "image_generation_jobs"."creative_design_id")
  );
