import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { processImageGenerationJob } from "@/features/creative-studio/process-image-generation-job";
import { PostgresImageGenerationQueue } from "@/lib/image-generation-queue";

let shuttingDown = false;

async function main() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  else if (existsSync(".env")) process.loadEnvFile(".env");
  if (process.env.IMAGE_GENERATION_WORKER_ENABLED !== "true") throw new Error("Set IMAGE_GENERATION_WORKER_ENABLED=true before starting the local image worker.");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required for authorized workspace content access.");
  if (!process.env.IMAGE_GENERATION_WORKER_DATABASE_URL) throw new Error("IMAGE_GENERATION_WORKER_DATABASE_URL is required for least-privilege queue access.");
  const queue = new PostgresImageGenerationQueue();
  console.info("[image-worker] Started. It processes configured providers only; no provider is enabled by this worker itself.");
  process.once("SIGINT", () => { shuttingDown = true; });
  process.once("SIGTERM", () => { shuttingDown = true; });
  try {
    while (!shuttingDown) {
      try {
        const claim = await queue.claim();
        if (claim) await processImageGenerationJob(claim);
        else await delay(1_500);
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? String(error.code) : "WORKER_ERROR";
        console.error(`[image-worker] Queue/processing loop recovered from ${code}.`);
        await delay(2_000);
      }
    }
  } finally {
    await queue.close();
  }
}

main().catch((error) => {
  console.error("[image-worker] Could not start:", error instanceof Error ? error.message : "Unknown startup error.");
  process.exitCode = 1;
});
