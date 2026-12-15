CREATE TABLE "video_projects" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "purpose" TEXT NOT NULL,
    "video_type" TEXT NOT NULL,
    "visual_style" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "industry" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "aspect_ratio" TEXT NOT NULL,
    "export_resolution" TEXT NOT NULL,
    "script" TEXT NOT NULL DEFAULT '',
    "scenes" JSONB NOT NULL,
    "voiceover_settings" JSONB NOT NULL,
    "presenter_settings" JSONB NOT NULL,
    "subtitle_settings" JSONB NOT NULL,
    "music_settings" JSONB NOT NULL,
    "branding_settings" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "video_projects_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "video_projects_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
      REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "video_projects_organization_id_workspace_id_id_key"
  ON "video_projects"("organization_id", "workspace_id", "id");
CREATE INDEX "video_projects_organization_id_workspace_id_updated_at_idx"
  ON "video_projects"("organization_id", "workspace_id", "updated_at");

ALTER TABLE "video_projects" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "video_projects" FORCE ROW LEVEL SECURITY;
CREATE POLICY "video_projects_member_access" ON "video_projects"
    FOR ALL USING (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_projects"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
    )
    WITH CHECK (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_projects"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
      AND EXISTS (SELECT 1 FROM "workspaces" w WHERE w."organization_id" = "video_projects"."organization_id" AND w."id" = "video_projects"."workspace_id")
    );

CREATE TABLE "video_render_jobs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "video_project_id" UUID NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "provider_id" TEXT,
    "target_resolution" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'WAITING_FOR_PROVIDER',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "error_message" TEXT,
    "cancel_requested_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "video_render_jobs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "video_render_jobs_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
      REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "video_render_jobs_video_project_fkey" FOREIGN KEY ("organization_id", "workspace_id", "video_project_id")
      REFERENCES "video_projects"("organization_id", "workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "video_render_jobs_progress_check" CHECK ("progress" BETWEEN 0 AND 100),
    CONSTRAINT "video_render_jobs_attempts_check" CHECK ("attempt_count" >= 0 AND "max_attempts" > 0)
);

CREATE UNIQUE INDEX "video_render_jobs_organization_id_workspace_id_id_key"
  ON "video_render_jobs"("organization_id", "workspace_id", "id");
CREATE UNIQUE INDEX "video_render_jobs_idempotency_key_key"
  ON "video_render_jobs"("organization_id", "workspace_id", "idempotency_key");
CREATE INDEX "video_render_jobs_status_created_at_idx" ON "video_render_jobs"("status", "created_at");
CREATE INDEX "video_render_jobs_tenant_project_created_idx"
  ON "video_render_jobs"("organization_id", "workspace_id", "video_project_id", "created_at");

ALTER TABLE "video_render_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "video_render_jobs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "video_render_jobs_member_access" ON "video_render_jobs"
    FOR ALL USING (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_render_jobs"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
    )
    WITH CHECK (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_render_jobs"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
      AND EXISTS (SELECT 1 FROM "workspaces" w WHERE w."organization_id" = "video_render_jobs"."organization_id" AND w."id" = "video_render_jobs"."workspace_id")
      AND EXISTS (SELECT 1 FROM "video_projects" v WHERE v."organization_id" = "video_render_jobs"."organization_id" AND v."workspace_id" = "video_render_jobs"."workspace_id" AND v."id" = "video_render_jobs"."video_project_id")
    );
