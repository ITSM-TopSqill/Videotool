import type { OwnedInferenceJobRequest, OwnedInferenceJobStatus, OwnedInferenceWorkerClient } from "./types";
import { isApproved } from "@/features/ai-video/adapters/approval";

/**
 * HTTP client for *our* inference worker running on a GPU host we control.
 * Points at OWNED_INFERENCE_WORKER_URL — never at fal/Runway/RunPod public gen APIs.
 *
 * The bearer token is server-env only (OWNED_INFERENCE_WORKER_TOKEN). Never send it to browsers.
 */
export type InferenceEnvMap = NodeJS.ProcessEnv | Record<string, string | undefined>;

export function createOwnedInferenceWorkerClient(
  environment: InferenceEnvMap = process.env,
  fetchImpl: typeof fetch = fetch,
): OwnedInferenceWorkerClient | null {
  const base = environment.OWNED_INFERENCE_WORKER_URL?.trim().replace(/\/$/, "");
  if (!base) return null;
  const token = environment.OWNED_INFERENCE_WORKER_TOKEN?.trim() || "";
  if (!token || token.length < 24) {
    throw new Error(
      "OWNED_INFERENCE_WORKER_URL is set but OWNED_INFERENCE_WORKER_TOKEN is missing or shorter than 24 characters. No request was sent.",
    );
  }

  async function call(path: string, init?: RequestInit, ownerId?: string) {
    if (!isApproved("VIDEO_AI_PROVIDER_APPROVED", environment) && !isApproved("GPU_SPENDING_APPROVED", environment)) {
      throw new Error("Owned inference worker calls require VIDEO_AI_PROVIDER_APPROVED or GPU_SPENDING_APPROVED. No request was sent.");
    }
    const response = await fetchImpl(`${base}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...(ownerId ? { "X-Owner-Id": ownerId } : {}),
        ...(init?.headers ?? {}),
      },
    });
    const text = await response.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (!response.ok) throw new Error(`Owned inference worker ${response.status}: ${text.slice(0, 400)}`);
    return body as Record<string, unknown>;
  }

  return {
    async submit(request: OwnedInferenceJobRequest) {
      const ownerId = request.ownerId?.trim();
      if (!ownerId) {
        throw new Error("Owned inference submit requires ownerId for job isolation. No request was sent.");
      }
      const body = await call("/v1/generate", { method: "POST", body: JSON.stringify(request) }, ownerId);
      const jobId = typeof body.jobId === "string" ? body.jobId : typeof body.id === "string" ? body.id : "";
      if (!jobId) throw new Error("Owned inference worker did not return a jobId.");
      return { jobId };
    },
    async getJob(jobId: string, ownerId?: string) {
      // ownerId optional on type surface for back-compat; worker requires X-Owner-Id.
      const owner = ownerId?.trim() || "";
      if (!owner) {
        throw new Error("getJob requires ownerId for isolation. No request was sent.");
      }
      const body = await call(`/v1/jobs/${encodeURIComponent(jobId)}`, undefined, owner);
      return {
        jobId,
        state: String(body.state ?? "QUEUED").toUpperCase() as OwnedInferenceJobStatus["state"],
        progress: Number(body.progress ?? 0),
        message: typeof body.message === "string" ? body.message : undefined,
        outputUrl: typeof body.outputUrl === "string" ? body.outputUrl : undefined,
      };
    },
    async cancel(jobId: string, ownerId?: string) {
      const owner = ownerId?.trim() || "";
      if (!owner) {
        throw new Error("cancel requires ownerId for isolation. No request was sent.");
      }
      await call(`/v1/jobs/${encodeURIComponent(jobId)}/cancel`, { method: "POST", body: "{}" }, owner);
    },
    async uploadAsset(input) {
      const ownerId = input.ownerId.trim();
      if (!ownerId) throw new Error("uploadAsset requires ownerId. No request was sent.");
      const contentBase64 = Buffer.from(input.bytes).toString("base64");
      const body = await call(
        "/v1/assets/upload",
        {
          method: "POST",
          body: JSON.stringify({
            filename: input.filename,
            contentBase64,
            ownerId,
          }),
        },
        ownerId,
      );
      const sourceImageUrl =
        typeof body.sourceImageUrl === "string"
          ? body.sourceImageUrl
          : typeof body.path === "string"
            ? body.path
            : "";
      if (!sourceImageUrl) throw new Error("Owned worker upload did not return sourceImageUrl.");
      return { sourceImageUrl };
    },
    async downloadOutput(jobId: string, ownerId: string) {
      const owner = ownerId.trim();
      if (!owner) throw new Error("downloadOutput requires ownerId. No request was sent.");
      if (!isApproved("VIDEO_AI_PROVIDER_APPROVED", environment) && !isApproved("GPU_SPENDING_APPROVED", environment)) {
        throw new Error("Owned inference worker calls require VIDEO_AI_PROVIDER_APPROVED or GPU_SPENDING_APPROVED. No request was sent.");
      }
      const response = await fetchImpl(`${base}/v1/jobs/${encodeURIComponent(jobId)}/output`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Owner-Id": owner,
        },
      });
      if (!response.ok || !response.body) {
        const text = await response.text().catch(() => "");
        throw new Error(`Owned worker output download failed: HTTP ${response.status} ${text.slice(0, 200)}`);
      }
      return response.body as unknown as AsyncIterable<Uint8Array>;
    },
  };
}

export function resolveOwnedInferenceWorkerStatus(environment: InferenceEnvMap = process.env) {
  const base = environment.OWNED_INFERENCE_WORKER_URL?.trim();
  if (!base) {
    return {
      configured: false,
      message: "OWNED_INFERENCE_WORKER_URL is not set. Browser customers will use conventional fallbacks until our remote Wan worker is approved and deployed.",
    };
  }
  const token = environment.OWNED_INFERENCE_WORKER_TOKEN?.trim() || "";
  if (!token || token.length < 24) {
    return {
      configured: false,
      message: "OWNED_INFERENCE_WORKER_URL is set but OWNED_INFERENCE_WORKER_TOKEN is missing or too short. Worker calls remain disabled.",
    };
  }
  return {
    configured: true,
    message: "Owned inference worker URL + server-side token are configured. Live calls still require approval gates. Token is never sent to browsers. This is our self-hosted worker, not a third-party generation API.",
  };
}
