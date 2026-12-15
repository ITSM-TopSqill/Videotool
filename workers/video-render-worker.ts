import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { claimNextVideoRenderJob, closeVideoWorkerPool, withWorkerClient } from "@/lib/video-worker-queue";
import { processVideoRenderJob } from "@/features/video-studio/process-video-render-job";

let shuttingDown = false;
let activeController: AbortController | undefined;

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  else if (existsSync(".env")) process.loadEnvFile(".env");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for tenant-scoped project access.");
  if (!process.env.VIDEO_WORKER_DATABASE_URL) throw new Error("VIDEO_WORKER_DATABASE_URL is required for least-privilege queue access.");
  console.info("[video-worker] Started. It assembles supplied media only; it does not generate AI media.");
  process.once("SIGINT", () => {
    shuttingDown = true;
    activeController?.abort();
  });
  process.once("SIGTERM", () => {
    shuttingDown = true;
    activeController?.abort();
  });
  try {
    while (!shuttingDown) {
      const job = await withWorkerClient(claimNextVideoRenderJob);
      if (job) {
        await processVideoRenderJob(job, {
          shuttingDown: () => shuttingDown,
          onActiveController: (controller) => {
            activeController = controller;
          },
        });
      } else {
        await delay(1500);
      }
    }
  } finally {
    await closeVideoWorkerPool();
  }
}

void main().catch((error: unknown) => {
  console.error("[video-worker] Fatal worker error:", error);
  process.exitCode = 1;
});
