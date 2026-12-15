ALTER TABLE "video_render_jobs" ADD COLUMN "requested_by_user_id" TEXT;
UPDATE "video_render_jobs" j
SET "requested_by_user_id" = (
  SELECT m."user_id" FROM "memberships" m
  WHERE m."organization_id" = j."organization_id"
  ORDER BY CASE WHEN m."role" = 'OWNER' THEN 0 WHEN m."role" = 'ADMIN' THEN 1 ELSE 2 END, m."created_at"
  LIMIT 1
);
ALTER TABLE "video_render_jobs" ALTER COLUMN "requested_by_user_id" SET NOT NULL;
ALTER TABLE "video_render_jobs" ADD COLUMN "next_attempt_at" TIMESTAMP(3);
ALTER TABLE "video_render_jobs" ADD COLUMN "worker_lease_expires_at" TIMESTAMP(3);
ALTER TABLE "video_render_jobs" ADD COLUMN "output_asset_id" UUID;
ALTER TABLE "video_render_jobs" ADD CONSTRAINT "video_render_jobs_output_asset_fkey"
  FOREIGN KEY ("organization_id", "workspace_id", "output_asset_id")
  REFERENCES "video_assets"("organization_id", "workspace_id", "id") ON DELETE SET NULL ("output_asset_id") ON UPDATE CASCADE;
CREATE INDEX "video_render_jobs_claim_idx" ON "video_render_jobs"("status", "next_attempt_at", "worker_lease_expires_at", "created_at");

-- The worker role can inspect/update render-queue fields only. It cannot read project,
-- asset, brand, draft, or other customer content. Access is additionally restricted
-- by the role-specific RLS policy below.
CREATE POLICY "video_render_jobs_worker_queue" ON "video_render_jobs"
  FOR ALL USING (current_user = 'uas_video_worker')
  WITH CHECK (current_user = 'uas_video_worker');

ALTER TABLE "video_assets" DROP CONSTRAINT "video_assets_size_check";
ALTER TABLE "video_assets" ADD CONSTRAINT "video_assets_size_check"
  CHECK (
    "size_bytes" > 0 AND
    (("category" = 'UPLOAD' AND "size_bytes" <= 104857600) OR
     ("category" = 'EXPORT' AND "size_bytes" <= 2147483648))
  );
