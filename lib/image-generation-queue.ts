import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import type { JobQueue, LeasedJob } from "@/lib/job-queue";

export type ClaimedImageGenerationJob = {
  id: string;
  organization_id: string;
  workspace_id: string;
  creative_design_id: string;
  requested_by_user_id: string;
  attempt_count: number;
  max_attempts: number;
};

let workerPool: Pool | undefined;
function getPool() {
  if (workerPool) return workerPool;
  const connectionString = process.env.IMAGE_GENERATION_WORKER_DATABASE_URL;
  if (!connectionString) throw new Error("IMAGE_GENERATION_WORKER_DATABASE_URL is required for the image generation worker.");
  workerPool = new Pool({ connectionString, max: 2, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 5_000, application_name: "universal-ai-studio-image-worker" });
  return workerPool;
}

export async function withImageWorkerClient<T>(work: (client: PoolClient) => Promise<T>) {
  const client = await getPool().connect();
  try { return await work(client); }
  finally { client.release(); }
}

export async function claimNextImageGenerationJob(client: Pick<PoolClient, "query">): Promise<LeasedJob<ClaimedImageGenerationJob> | null> {
  const leaseToken = randomUUID();
  await client.query("BEGIN");
  try {
    await client.query(`UPDATE image_generation_jobs SET status='FAILED', error_summary='Worker lease expired after the final allowed attempt.', finished_at=now(), worker_lease_token=NULL, worker_lease_expires_at=NULL, updated_at=now() WHERE status='PROCESSING' AND worker_lease_expires_at < now() AND attempt_count >= max_attempts`);
    const result = await client.query<ClaimedImageGenerationJob>(`
      WITH candidate AS (
        SELECT id FROM image_generation_jobs
        WHERE attempt_count < max_attempts AND (
          status='QUEUED' OR (status='RETRY_WAIT' AND (next_attempt_at IS NULL OR next_attempt_at <= now())) OR
          (status='PROCESSING' AND worker_lease_expires_at < now())
        )
        ORDER BY created_at
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE image_generation_jobs job SET
        status='PROCESSING', progress=(job.completed_count * 100 / GREATEST(job.variation_count, 1)),
        attempt_count=job.attempt_count + 1, started_at=now(), finished_at=NULL,
        error_summary=CASE WHEN job.status='PROCESSING' THEN 'A prior worker stopped; generation resumed from saved outputs.' ELSE NULL END,
        next_attempt_at=NULL, worker_lease_token=$1, worker_lease_expires_at=now() + interval '5 minutes', updated_at=now()
      FROM candidate WHERE job.id=candidate.id
      RETURNING job.id, job.organization_id, job.workspace_id, job.creative_design_id, job.requested_by_user_id, job.attempt_count, job.max_attempts
    `, [leaseToken]);
    await client.query("COMMIT");
    const job = result.rows[0];
    return job ? { job, leaseToken } : null;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export async function closeImageWorkerPool() {
  await workerPool?.end();
  workerPool = undefined;
}

export class PostgresImageGenerationQueue implements JobQueue<ClaimedImageGenerationJob> {
  async claim() { return withImageWorkerClient(claimNextImageGenerationJob); }
  async close() { await closeImageWorkerPool(); }
}
