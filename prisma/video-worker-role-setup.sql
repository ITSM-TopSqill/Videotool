-- Run with a database administrator against the application database after applying migrations.
-- Set the login password through a local secret manager; never commit a real password here.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uas_video_worker') THEN
    CREATE ROLE uas_video_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO uas_video_worker;
-- The job table's member policy uses these tables in RLS subqueries. Their own
-- RLS policies expose no rows without app.user_id/app.organization_id context.
GRANT SELECT (organization_id, user_id) ON memberships TO uas_video_worker;
GRANT SELECT (organization_id, id) ON workspaces TO uas_video_worker;
GRANT SELECT (organization_id, workspace_id, id) ON video_projects TO uas_video_worker;
GRANT SELECT (
  id, organization_id, workspace_id, video_project_id, requested_by_user_id,
  status, progress, attempt_count, max_attempts, cancel_requested_at,
  next_attempt_at, worker_lease_expires_at, created_at, reel_id
) ON video_render_jobs TO uas_video_worker;
GRANT UPDATE (
  status, progress, attempt_count, error_message, started_at, finished_at,
  next_attempt_at, worker_lease_expires_at, updated_at
) ON video_render_jobs TO uas_video_worker;

-- Deliberately no permissions on projects, assets, drafts, brands, users, or sessions.
