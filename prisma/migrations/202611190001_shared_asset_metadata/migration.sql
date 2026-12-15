ALTER TABLE "video_assets"
  ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "version_group_id" UUID,
  ADD COLUMN "version_number" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "is_current" BOOLEAN NOT NULL DEFAULT TRUE;

UPDATE "video_assets" SET "version_group_id" = "id" WHERE "version_group_id" IS NULL;
ALTER TABLE "video_assets" ALTER COLUMN "version_group_id" SET NOT NULL;
ALTER TABLE "video_assets" ADD CONSTRAINT "video_assets_version_number_check" CHECK ("version_number" > 0);
CREATE INDEX "video_assets_tenant_current_created_idx" ON "video_assets"("organization_id", "workspace_id", "is_current", "created_at");
CREATE INDEX "video_assets_tenant_tags_gin_idx" ON "video_assets" USING GIN ("tags");
CREATE INDEX "video_assets_tenant_version_idx" ON "video_assets"("organization_id", "workspace_id", "version_group_id", "version_number");
CREATE UNIQUE INDEX "video_assets_workspace_upload_hash_key" ON "video_assets"("organization_id", "workspace_id", "checksum_sha256") WHERE "category" = 'UPLOAD' AND "is_current" = TRUE;
CREATE UNIQUE INDEX "video_assets_one_current_version_key" ON "video_assets"("organization_id", "workspace_id", "version_group_id") WHERE "is_current" = TRUE;

CREATE TABLE "asset_usages" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "asset_id" UUID NOT NULL,
  "studio" TEXT NOT NULL,
  "record_id" UUID NOT NULL,
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "asset_usages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "asset_usages_asset_fkey" FOREIGN KEY ("organization_id", "workspace_id", "asset_id") REFERENCES "video_assets"("organization_id", "workspace_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "asset_usages_studio_check" CHECK ("studio" IN ('CONTENT', 'CREATIVE', 'BROCHURE', 'PRESENTATION', 'VIDEO', 'PROJECT'))
);
CREATE UNIQUE INDEX "asset_usages_record_asset_key" ON "asset_usages"("organization_id", "workspace_id", "asset_id", "studio", "record_id");
CREATE INDEX "asset_usages_record_idx" ON "asset_usages"("organization_id", "workspace_id", "studio", "record_id");
ALTER TABLE "asset_usages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "asset_usages" FORCE ROW LEVEL SECURITY;
CREATE POLICY "asset_usages_member_access" ON "asset_usages" FOR ALL
  USING ("organization_id"::text = NULLIF(current_setting('app.organization_id', true), '') AND EXISTS (
    SELECT 1 FROM "memberships" m WHERE m."organization_id" = "asset_usages"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
  ))
  WITH CHECK ("organization_id"::text = NULLIF(current_setting('app.organization_id', true), '') AND EXISTS (
    SELECT 1 FROM "memberships" m WHERE m."organization_id" = "asset_usages"."organization_id" AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
  ));
