-- Durable AI video generation jobs (separate from conventional FFmpeg render jobs)
-- and a provider-neutral usage ledger (reservations/settlements; no payment processing).

CREATE TABLE "video_generation_jobs" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "video_project_id" UUID NOT NULL,
  "requested_by_user_id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "provider_id" TEXT,
  "provider_job_id" TEXT,
  "mode" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "source_asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "aspect_ratio" TEXT NOT NULL,
  "export_resolution" TEXT NOT NULL,
  "duration_seconds" INTEGER NOT NULL,
  "language" TEXT NOT NULL DEFAULT 'Indian English',
  "status" TEXT NOT NULL DEFAULT 'WAITING_FOR_PROVIDER',
  "progress" INTEGER NOT NULL DEFAULT 0,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "max_attempts" INTEGER NOT NULL DEFAULT 3,
  "error_message" TEXT,
  "cancel_requested_at" TIMESTAMP(3),
  "next_attempt_at" TIMESTAMP(3),
  "worker_lease_expires_at" TIMESTAMP(3),
  "output_asset_id" UUID,
  "usage_event_id" UUID,
  "started_at" TIMESTAMP(3),
  "finished_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "video_generation_jobs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "video_generation_jobs_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
    REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "video_generation_jobs_project_fkey" FOREIGN KEY ("organization_id", "workspace_id", "video_project_id")
    REFERENCES "video_projects"("organization_id", "workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "video_generation_jobs_mode_check" CHECK ("mode" IN (
    'TEXT_TO_VIDEO', 'IMAGE_TO_VIDEO', 'VIDEO_TO_VIDEO', 'CLIP_TO_VIDEO',
    'IMAGE_SEQUENCE_TO_VIDEO', 'VIDEO_ENHANCEMENT', 'LONG_VIDEO_REPURPOSING',
    'PRESENTATION_TO_VIDEO', 'PRODUCT_IMAGE_TO_MARKETING_VIDEO'
  )),
  CONSTRAINT "video_generation_jobs_resolution_check" CHECK ("export_resolution" IN ('HD', 'FULL_HD', '4K')),
  CONSTRAINT "video_generation_jobs_ratio_check" CHECK ("aspect_ratio" IN ('9:16', '16:9', '1:1', '4:5', '3:2')),
  CONSTRAINT "video_generation_jobs_duration_check" CHECK ("duration_seconds" BETWEEN 1 AND 1800),
  CONSTRAINT "video_generation_jobs_progress_check" CHECK ("progress" BETWEEN 0 AND 100),
  CONSTRAINT "video_generation_jobs_attempts_check" CHECK ("attempt_count" BETWEEN 0 AND "max_attempts" AND "max_attempts" BETWEEN 1 AND 5),
  CONSTRAINT "video_generation_jobs_status_check" CHECK ("status" IN (
    'WAITING_FOR_PROVIDER', 'QUEUED', 'RUNNING', 'RETRY_WAIT', 'SUCCEEDED', 'FAILED', 'CANCELLED'
  ))
);

CREATE UNIQUE INDEX "video_generation_jobs_org_workspace_id_key"
  ON "video_generation_jobs"("organization_id", "workspace_id", "id");
CREATE UNIQUE INDEX "video_generation_jobs_idempotency_key"
  ON "video_generation_jobs"("organization_id", "workspace_id", "idempotency_key");
CREATE INDEX "video_generation_jobs_queue_idx"
  ON "video_generation_jobs"("status", "next_attempt_at", "worker_lease_expires_at", "created_at");
CREATE INDEX "video_generation_jobs_project_idx"
  ON "video_generation_jobs"("organization_id", "workspace_id", "video_project_id", "created_at");

ALTER TABLE "video_generation_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "video_generation_jobs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "video_generation_jobs_member_access" ON "video_generation_jobs"
  FOR ALL USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_generation_jobs"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
  )
  WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_generation_jobs"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
    AND EXISTS (SELECT 1 FROM "workspaces" w WHERE w."organization_id" = "video_generation_jobs"."organization_id" AND w."id" = "video_generation_jobs"."workspace_id")
    AND EXISTS (SELECT 1 FROM "video_projects" p WHERE p."organization_id" = "video_generation_jobs"."organization_id" AND p."workspace_id" = "video_generation_jobs"."workspace_id" AND p."id" = "video_generation_jobs"."video_project_id")
  );

CREATE TABLE "video_usage_events" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "video_project_id" UUID,
  "job_id" UUID,
  "job_kind" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "units" INTEGER NOT NULL,
  "unit_label" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RESERVED',
  "note" TEXT NOT NULL DEFAULT '',
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "settled_at" TIMESTAMP(3),
  CONSTRAINT "video_usage_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "video_usage_events_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
    REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "video_usage_events_job_kind_check" CHECK ("job_kind" IN ('RENDER', 'GENERATION', 'SPEECH', 'TRANSCRIPTION')),
  CONSTRAINT "video_usage_events_event_type_check" CHECK ("event_type" IN ('RESERVE', 'SETTLE', 'REFUND', 'ADJUST')),
  CONSTRAINT "video_usage_events_status_check" CHECK ("status" IN ('RESERVED', 'SETTLED', 'REFUNDED', 'CANCELLED')),
  CONSTRAINT "video_usage_events_units_check" CHECK ("units" BETWEEN 0 AND 1000000)
);

CREATE UNIQUE INDEX "video_usage_events_org_workspace_id_key"
  ON "video_usage_events"("organization_id", "workspace_id", "id");
CREATE INDEX "video_usage_events_workspace_created_idx"
  ON "video_usage_events"("organization_id", "workspace_id", "created_at");
CREATE INDEX "video_usage_events_kind_status_idx"
  ON "video_usage_events"("organization_id", "workspace_id", "job_kind", "status", "created_at");

ALTER TABLE "video_usage_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "video_usage_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY "video_usage_events_member_access" ON "video_usage_events"
  FOR ALL USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_usage_events"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
  )
  WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_usage_events"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
    AND EXISTS (SELECT 1 FROM "workspaces" w WHERE w."organization_id" = "video_usage_events"."organization_id" AND w."id" = "video_usage_events"."workspace_id")
  );
