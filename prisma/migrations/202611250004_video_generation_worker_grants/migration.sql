-- Least-privilege queue grants for AI generation jobs (same worker role as FFmpeg renders).
GRANT SELECT (
  id, organization_id, workspace_id, video_project_id, requested_by_user_id,
  mode, prompt, source_asset_ids, aspect_ratio, export_resolution, duration_seconds, language,
  provider_id, provider_job_id, status, progress, attempt_count, max_attempts,
  cancel_requested_at, next_attempt_at, worker_lease_expires_at, created_at
) ON video_generation_jobs TO uas_video_worker;

GRANT UPDATE (
  status, progress, attempt_count, error_message, provider_id, provider_job_id,
  started_at, finished_at, next_attempt_at, worker_lease_expires_at, updated_at
) ON video_generation_jobs TO uas_video_worker;

DROP POLICY IF EXISTS "video_generation_jobs_worker_queue" ON "video_generation_jobs";
CREATE POLICY "video_generation_jobs_worker_queue" ON "video_generation_jobs"
  FOR ALL
  USING (current_user = 'uas_video_worker')
  WITH CHECK (current_user = 'uas_video_worker');
