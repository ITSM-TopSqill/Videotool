CREATE TABLE "video_project_versions" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "video_project_id" UUID NOT NULL,
  "version_number" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "video_project_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "video_project_versions_project_fkey"
    FOREIGN KEY ("organization_id", "workspace_id", "video_project_id")
    REFERENCES "video_projects"("organization_id", "workspace_id", "id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "video_project_versions_project_version_key"
  ON "video_project_versions"("organization_id", "workspace_id", "video_project_id", "version_number");
CREATE UNIQUE INDEX "video_project_versions_organization_id_workspace_id_id_key"
  ON "video_project_versions"("organization_id", "workspace_id", "id");
CREATE INDEX "video_project_versions_project_created_idx"
  ON "video_project_versions"("organization_id", "workspace_id", "video_project_id", "created_at");

ALTER TABLE "video_project_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "video_project_versions" FORCE ROW LEVEL SECURITY;
CREATE POLICY "video_project_versions_member_access" ON "video_project_versions" FOR ALL
  USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "video_project_versions"."organization_id"
        AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
    )
  )
  WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "video_project_versions"."organization_id"
        AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
    )
    AND EXISTS (
      SELECT 1 FROM "video_projects" v
      WHERE v."organization_id" = "video_project_versions"."organization_id"
        AND v."workspace_id" = "video_project_versions"."workspace_id"
        AND v."id" = "video_project_versions"."video_project_id"
    )
  );

ALTER TABLE "asset_usages" DROP CONSTRAINT "asset_usages_studio_check";
ALTER TABLE "asset_usages" ADD CONSTRAINT "asset_usages_studio_check"
  CHECK ("studio" IN ('CONTENT', 'CREATIVE', 'BROCHURE', 'PRESENTATION', 'VIDEO', 'VIDEO_VERSION', 'PROJECT', 'TEMPLATE', 'BROCHURE_SOURCE'));
