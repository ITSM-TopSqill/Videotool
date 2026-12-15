import { readFile } from "node:fs/promises";
import path from "node:path";
import { createOwnedInferenceWorkerClient, type InferenceEnvMap } from "@/infra/gpu/owned-inference-worker";
import type { VideoGenerationProvider } from "../types";
import { requireApproval } from "./approval";

type OwnerContext = { ownerId?: string };

/**
 * App-facing adapter for our owned Wan HTTP worker (RunPod/GCP host).
 * Uses OWNED_INFERENCE_WORKER_URL + OWNED_INFERENCE_WORKER_TOKEN (server env only).
 * Never Fal/Runway/RunPod public generation endpoints.
 */
export function createOwnedWanWorkerProvider(
  environment: InferenceEnvMap = process.env,
  fetchImpl: typeof fetch = fetch,
): VideoGenerationProvider | null {
  let client;
  try {
    client = createOwnedInferenceWorkerClient(environment, fetchImpl);
  } catch {
    return null;
  }
  if (!client) return null;

  /** In-process cache; crash recovery uses ownerId from Video Studio job (organization_id). */
  const owners = new Map<string, string>();

  function resolveOwner(providerJobId: string, context?: OwnerContext) {
    const fromContext = context?.ownerId?.trim();
    if (fromContext) {
      owners.set(providerJobId, fromContext);
      return fromContext;
    }
    const cached = owners.get(providerJobId);
    if (!cached) {
      throw new Error("Unknown owned-worker job id (pass ownerId from the tenant generation job).");
    }
    return cached;
  }

  async function stageSourceImage(ownerId: string, source: string | undefined) {
    if (!source?.trim()) return undefined;
    const trimmed = source.trim();
    // Already a worker-local path returned from a prior upload.
    if (trimmed.startsWith("/var/lib/wan-worker/") || trimmed.startsWith("/models/")) {
      return trimmed;
    }
    // Local app media path — upload securely to the worker (no browser credentials).
    if (/^[A-Za-z]:[\\/]/.test(trimmed) || trimmed.startsWith("/") || trimmed.startsWith("file:")) {
      const localPath = trimmed.startsWith("file:") ? trimmed.replace(/^file:\/\//, "") : trimmed;
      const bytes = await readFile(localPath);
      const uploaded = await client!.uploadAsset({
        ownerId,
        filename: path.basename(localPath) || "source.png",
        bytes,
      });
      return uploaded.sourceImageUrl;
    }
    // Asset id without a resolvable path — fail closed rather than SSRF-fetch.
    throw new Error(
      "IMAGE_TO_VIDEO for owned Wan requires a local workspace media path so the server can stage the still to the worker. No request was sent.",
    );
  }

  return {
    id: "owned-wan-worker",
    label: "Owned Wan 2.2 TI2V worker",
    capabilities: {
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      aspectRatios: ["16:9", "9:16"],
      resolutions: ["HD"],
      maxDurationSeconds: 5,
      voiceLanguages: [],
      voiceGenders: [],
      presenterStyles: [],
      supportsCancellation: true,
    },
    async submit(input) {
      requireApproval("VIDEO_AI_PROVIDER_APPROVED", "Owned Wan worker generation", environment);
      if (input.mode !== "TEXT_TO_VIDEO" && input.mode !== "IMAGE_TO_VIDEO") {
        throw new Error(`Owned Wan worker does not support mode ${input.mode}.`);
      }
      const ownerId = input.ownerId?.trim();
      if (!ownerId) {
        throw new Error("Owned Wan worker submit requires ownerId (organization). No request was sent.");
      }
      if (input.mode === "IMAGE_TO_VIDEO" && !input.sourceImageUrl && !input.sourceAssetIds[0]) {
        throw new Error("IMAGE_TO_VIDEO requires sourceImageUrl or a source asset id.");
      }
      const staged =
        input.mode === "IMAGE_TO_VIDEO"
          ? await stageSourceImage(ownerId, input.sourceImageUrl || input.sourceAssetIds[0])
          : undefined;
      // Worker TI2V sizes are 1280×704 / 704×1280 only — coerce any Studio label to HD.
      const { jobId } = await client!.submit({
        mode: input.mode,
        prompt: input.prompt,
        negativePrompt: input.negativePrompt,
        durationSeconds: Math.min(5, Math.max(1, input.durationSeconds)),
        aspectRatio: input.aspectRatio,
        resolution: "HD",
        sourceImageUrl: staged,
        idempotencyKey: input.idempotencyKey,
        ownerId,
      });
      owners.set(jobId, ownerId);
      return { providerJobId: jobId };
    },
    async getJob(providerJobId, context) {
      const ownerId = resolveOwner(providerJobId, context);
      const status = await client!.getJob(providerJobId, ownerId);
      const state =
        status.state === "SUCCEEDED" || status.state === "FAILED" || status.state === "CANCELLED" || status.state === "RUNNING" || status.state === "QUEUED"
          ? status.state
          : "RUNNING";
      return {
        providerJobId,
        state,
        progress: status.progress,
        safeMessage: status.message,
      };
    },
    async cancel(providerJobId, context) {
      const ownerId = resolveOwner(providerJobId, context);
      await client!.cancel(providerJobId, ownerId);
    },
    async readOutput(providerJobId, context) {
      const ownerId = resolveOwner(providerJobId, context);
      return client!.downloadOutput(providerJobId, ownerId);
    },
  };
}
