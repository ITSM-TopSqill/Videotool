import { Pool, type PoolClient } from "pg";

let workerPool: Pool | undefined;

export type WorkerEnvMap = NodeJS.ProcessEnv | Record<string, string | undefined>;

export function isLocalVideoWorkerConfigured(environment: WorkerEnvMap = process.env) {
  return environment.VIDEO_RENDER_WORKER_ENABLED === "true" && Boolean(environment.VIDEO_WORKER_DATABASE_URL?.trim());
}

export function getVideoWorkerPool() {
  if (workerPool) return workerPool;
  const connectionString = process.env.VIDEO_WORKER_DATABASE_URL;
  if (!connectionString) throw new Error("VIDEO_WORKER_DATABASE_URL is required for the local video worker.");
  workerPool = new Pool({ connectionString, max: 2, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5000, application_name: "universal-ai-studio-video-worker" });
  return workerPool;
}

export async function withWorkerClient<T>(run: (client: PoolClient) => Promise<T>) {
  const client = await getVideoWorkerPool().connect();
  try { return await run(client); }
  finally { client.release(); }
}

export type ClaimedVideoJob = {
  id: string;
  organization_id: string;
  workspace_id: string;
  video_project_id: string;
  requested_by_user_id: string;
  attempt_count: number;
  max_attempts: number;
  reel_id: string | null;
};

export async function claimNextVideoRenderJob(client: Pick<PoolClient, "query">): Promise<ClaimedVideoJob | null> {
  await client.query("BEGIN");
  try {
    await client.query(`UPDATE video_render_jobs SET status='FAILED', error_message='Worker lease expired after the final allowed attempt.', finished_at=now(), worker_lease_expires_at=NULL, updated_at=now() WHERE status='RUNNING' AND worker_lease_expires_at < now() AND attempt_count >= max_attempts`);
    const result = await client.query<ClaimedVideoJob>(`
      WITH candidate AS (
        SELECT id FROM video_render_jobs
        WHERE attempt_count < max_attempts AND (
          status='QUEUED' OR (status='RETRY_WAIT' AND (next_attempt_at IS NULL OR next_attempt_at <= now())) OR
          (status='RUNNING' AND worker_lease_expires_at < now())
        )
        ORDER BY created_at
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE video_render_jobs job SET
        status='RUNNING', progress=CASE WHEN job.status='RUNNING' THEN 0 ELSE job.progress END,
        attempt_count=job.attempt_count + 1, started_at=now(), finished_at=NULL,
        error_message=CASE WHEN job.status='RUNNING' THEN 'A prior worker stopped; rendering restarted from the saved source files.' ELSE NULL END,
        next_attempt_at=NULL, worker_lease_expires_at=now() + interval '90 seconds', updated_at=now()
      FROM candidate WHERE job.id=candidate.id
      RETURNING job.id, job.organization_id, job.workspace_id, job.video_project_id, job.requested_by_user_id, job.attempt_count, job.max_attempts, job.reel_id
    `);
    await client.query("COMMIT");
    return result.rows[0] ?? null;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export async function closeVideoWorkerPool() {
  await workerPool?.end();
  workerPool = undefined;
}
