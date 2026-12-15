ALTER TABLE "video_assets" ADD COLUMN "archived_at" TIMESTAMP(3);
DROP INDEX "video_assets_workspace_upload_hash_key";
CREATE UNIQUE INDEX "video_assets_workspace_upload_hash_key" ON "video_assets"("organization_id", "workspace_id", "checksum_sha256") WHERE "category" = 'UPLOAD' AND "is_current" = TRUE AND "archived_at" IS NULL;
DROP INDEX "video_assets_one_current_version_key";
CREATE UNIQUE INDEX "video_assets_one_current_version_key" ON "video_assets"("organization_id", "workspace_id", "version_group_id") WHERE "is_current" = TRUE AND "archived_at" IS NULL;
