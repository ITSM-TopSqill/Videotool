/**
 * No-cost wiring check for real AI video (owned GPU/Wan worker).
 * Does not invent media. Optional /health probe when URL+token+approval are set.
 */
import { existsSync } from "node:fs";
import { resolveConfiguredVideoGenerationStatus, describeVideoAdapterCatalog } from "../features/ai-video/provider-registry";
import { assessOwnedWorkerReadiness } from "../features/video-studio/owned-worker-readiness";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
else if (existsSync(".env")) process.loadEnvFile(".env");

async function main() {
  const readiness = assessOwnedWorkerReadiness();
  const status = resolveConfiguredVideoGenerationStatus();

  console.log("=== AI video backend verify ===");
  console.log("Note: \"provider\" = approved generation backend adapter (owned GPU/Wan worker is the preferred path). FFmpeg Export MP4 is separate.");
  console.log("");
  console.log("configured (Studio AI ready):", status.configured);
  console.log("adapter:", status.providerId ?? "(none)", status.label ?? "");
  console.log("message:", status.message);
  console.log("");
  console.log("ownedWorkerReadiness.readyForProductionJobs:", readiness.readyForProductionJobs);
  console.log("missing:", readiness.missing.length ? readiness.missing.join(", ") : "(none)");
  for (const row of readiness.envVars) {
    console.log(`  ${row.set ? "SET " : "MISS"} ${row.name}${row.required ? " *" : ""} — ${row.purpose}`);
  }
  console.log("");
  console.log("adapter catalog:");
  for (const row of describeVideoAdapterCatalog()) {
    console.log(`  - ${row.id}: ${row.env}`);
  }

  const url = process.env.OWNED_INFERENCE_WORKER_URL?.trim().replace(/\/$/, "");
  const token = process.env.OWNED_INFERENCE_WORKER_TOKEN?.trim() || "";
  if (url && token.length >= 24 && process.env.VIDEO_AI_PROVIDER_APPROVED === "true") {
    console.log("");
    console.log(`Probing ${url}/health …`);
    try {
      const response = await fetch(`${url}/health`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const text = await response.text();
      console.log(`health HTTP ${response.status}: ${text.slice(0, 240)}`);
      if (!response.ok) process.exitCode = 2;
    } catch (error) {
      console.error("health probe failed:", error instanceof Error ? error.message : error);
      process.exitCode = 2;
    }
  } else {
    console.log("");
    console.log("Skipped /health probe (need OWNED_INFERENCE_WORKER_URL + TOKEN≥24 + VIDEO_AI_PROVIDER_APPROVED=true).");
    if (!readiness.readyForProductionJobs) process.exitCode = 1;
  }

  if (status.configured && readiness.readyForProductionJobs) {
    console.log("");
    console.log("Next: run `npm run video:ai-worker`, then Create → Text to Video → Generate (or Jobs → Request AI generation).");
  }
}

void main();
