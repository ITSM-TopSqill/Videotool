-- Run as a database administrator after applying migrations. Supply a unique
-- local password through the developer's secret store; never commit it here.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uas_image_worker') THEN
    CREATE ROLE uas_image_worker LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO uas_image_worker;
-- The member RLS policy references these identifiers. The worker-specific
-- policy grants access only to queue rows; these columns do not expose content.
GRANT SELECT (organization_id, user_id) ON memberships TO uas_image_worker;
GRANT SELECT (organization_id, id) ON workspaces TO uas_image_worker;
GRANT SELECT (organization_id, workspace_id, id) ON creative_designs TO uas_image_worker;
GRANT SELECT (
  id, organization_id, workspace_id, creative_design_id, requested_by_user_id,
  status, variation_count, completed_count, attempt_count, max_attempts, next_attempt_at,
  worker_lease_expires_at, created_at
) ON image_generation_jobs TO uas_image_worker;
GRANT UPDATE (
  status, progress, attempt_count, error_summary, started_at, finished_at,
  next_attempt_at, worker_lease_token, worker_lease_expires_at, updated_at
) ON image_generation_jobs TO uas_image_worker;
