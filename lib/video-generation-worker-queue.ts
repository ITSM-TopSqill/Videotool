import type { PoolClient } from "pg";
import type { ClaimedGenerationJob } from "@/features/video-studio/process-video-generation-job";

export async function claimNextVideoGenerationJob(client: Pick<PoolClient, "query">): Promise<ClaimedGenerationJob | null> {
  await client.query("BEGIN");
  try {
    await client.query(`UPDATE video_generation_jobs SET status='FAILED', error_message='Worker lease expired after the final allowed attempt.', finished_at=now(), worker_lease_expires_at=NULL, updated_at=now() WHERE status='RUNNING' AND worker_lease_expires_at < now() AND attempt_count >= max_attempts`);
    const result = await client.query<ClaimedGenerationJob>(`
      WITH candidate AS (
        SELECT id FROM video_generation_jobs
        WHERE attempt_count < max_attempts AND (
          status='QUEUED' OR (status='RETRY_WAIT' AND (next_attempt_at IS NULL OR next_attempt_at <= now())) OR
          (status='RUNNING' AND worker_lease_expires_at < now())
        )
        ORDER BY created_at
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE video_generation_jobs job SET
        status='RUNNING', progress=CASE WHEN job.status='RUNNING' THEN 0 ELSE job.progress END,
        attempt_count=job.attempt_count + 1, started_at=now(), finished_at=NULL,
        error_message=CASE WHEN job.status='RUNNING' THEN 'A prior AI worker stopped; generation will resume from provider state when possible.' ELSE NULL END,
        next_attempt_at=NULL, worker_lease_expires_at=now() + interval '90 seconds', updated_at=now()
      FROM candidate WHERE job.id=candidate.id
      RETURNING job.id, job.organization_id, job.workspace_id, job.video_project_id, job.requested_by_user_id,
        job.mode, job.prompt, job.source_asset_ids, job.aspect_ratio, job.export_resolution, job.duration_seconds,
        job.language, job.provider_job_id, job.attempt_count, job.max_attempts, job.cancel_requested_at
    `);
    await client.query("COMMIT");
    return result.rows[0] ?? null;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}
