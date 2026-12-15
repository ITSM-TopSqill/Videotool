ALTER TABLE "video_projects"
ADD COLUMN "creation_mode" TEXT NOT NULL DEFAULT 'text-to-video';

ALTER TABLE "video_projects"
ADD CONSTRAINT "video_projects_creation_mode_check"
CHECK ("creation_mode" IN (
  'text-to-video',
  'image-to-video',
  'video-to-video',
  'clip-to-video',
  'video-enhancement',
  'long-video-repurposing',
  'presentation-to-video',
  'product-image-marketing-video',
  'image-sequence-to-video'
));
