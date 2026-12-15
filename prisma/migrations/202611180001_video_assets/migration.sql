CREATE TABLE "video_assets" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "video_project_id" UUID,
  "category" TEXT NOT NULL DEFAULT 'UPLOAD',
  "original_name" TEXT NOT NULL,
  "storage_key" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size_bytes" BIGINT NOT NULL,
  "checksum_sha256" TEXT NOT NULL,
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_assets_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "video_assets_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id") REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "video_assets_video_project_fkey" FOREIGN KEY ("organization_id", "workspace_id", "video_project_id") REFERENCES "video_projects"("organization_id", "workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "video_assets_size_check" CHECK ("size_bytes" > 0 AND "size_bytes" <= 104857600),
  CONSTRAINT "video_assets_category_check" CHECK ("category" IN ('UPLOAD', 'EXPORT'))
);
CREATE UNIQUE INDEX "video_assets_storage_key_key" ON "video_assets"("storage_key");
CREATE UNIQUE INDEX "video_assets_organization_id_workspace_id_id_key" ON "video_assets"("organization_id", "workspace_id", "id");
CREATE INDEX "video_assets_tenant_project_created_idx" ON "video_assets"("organization_id", "workspace_id", "video_project_id", "created_at");
ALTER TABLE "video_assets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "video_assets" FORCE ROW LEVEL SECURITY;
CREATE POLICY "video_assets_member_access" ON "video_assets"
  FOR ALL USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_assets"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
  )
  WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (SELECT 1 FROM "memberships" m WHERE m."organization_id" = "video_assets"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), ''))
    AND EXISTS (SELECT 1 FROM "workspaces" w WHERE w."organization_id" = "video_assets"."organization_id" AND w."id" = "video_assets"."workspace_id")
    AND ("video_project_id" IS NULL OR EXISTS (SELECT 1 FROM "video_projects" v WHERE v."organization_id" = "video_assets"."organization_id" AND v."workspace_id" = "video_assets"."workspace_id" AND v."id" = "video_assets"."video_project_id"))
  );
