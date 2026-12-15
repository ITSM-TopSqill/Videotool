-- Multi-reel packaging metadata for long-video repurposing (manual highlights, not AI discovery).
ALTER TABLE "video_projects"
  ADD COLUMN IF NOT EXISTS "reel_collection" JSONB NOT NULL DEFAULT '{"sourceAssetId":"","reels":[]}'::jsonb;

ALTER TABLE "video_render_jobs"
  ADD COLUMN IF NOT EXISTS "reel_id" UUID;
