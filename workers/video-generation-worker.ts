import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { closeVideoWorkerPool, withWorkerClient } from "@/lib/video-worker-queue";
import { claimNextVideoGenerationJob } from "@/lib/video-generation-worker-queue";
import { processVideoGenerationJob } from "@/features/video-studio/process-video-generation-job";

let shuttingDown = false;

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  else if (existsSync(".env")) process.loadEnvFile(".env");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for tenant-scoped AI generation access.");
  if (!process.env.VIDEO_WORKER_DATABASE_URL) throw new Error("VIDEO_WORKER_DATABASE_URL is required for least-privilege queue access.");
  console.info("[video-ai-worker] Started. It calls configured AI providers only when VIDEO_AI_PROVIDER_APPROVED=true. It never invents media.");
  process.once("SIGINT", () => { shuttingDown = true; });
  process.once("SIGTERM", () => { shuttingDown = true; });
  try {
    while (!shuttingDown) {
      const job = await withWorkerClient(claimNextVideoGenerationJob);
      if (job) await processVideoGenerationJob(job);
      else await delay(2000);
    }
  } finally {
    await closeVideoWorkerPool();
  }
}

void main().catch((error: unknown) => {
  console.error("[video-ai-worker] Fatal worker error:", error);
  process.exitCode = 1;
});
