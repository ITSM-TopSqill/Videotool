-- Structured human research/fact-check claims for Video Studio (no automated web verification).
ALTER TABLE "video_projects"
  ADD COLUMN IF NOT EXISTS "research_claims" JSONB NOT NULL DEFAULT '[]'::jsonb;
