import type { VideoAspectRatio, VideoGenerationMode, VideoGenerationProvider, VideoGenerationJobSnapshot, VideoResolution } from "../types";
import { parseImageToVideoGenerationPrompt } from "@/features/video-studio/image-to-video";
import { requireApproval, type EnvMap } from "./approval";

const RUNWAY_VERSION = "2024-11-06";

function ratioFor(aspect: VideoAspectRatio, resolution: VideoResolution) {
  if (aspect === "9:16") return resolution === "FULL_HD" || resolution === "4K" ? "720:1280" : "720:1280";
  if (aspect === "1:1") return "960:960";
  if (aspect === "4:5") return "832:1104";
  return "1280:720";
}

function endpointFor(mode: VideoGenerationMode) {
  if (mode === "IMAGE_TO_VIDEO" || mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO") return "/v1/image_to_video";
  if (mode === "VIDEO_TO_VIDEO" || mode === "VIDEO_ENHANCEMENT" || mode === "CLIP_TO_VIDEO") return "/v1/video_to_video";
  return "/v1/text_to_video";
}

function modelFor(mode: VideoGenerationMode, environment: EnvMap) {
  const override = environment.RUNWAY_MODEL?.trim();
  if (override) return override;
  if (mode === "IMAGE_TO_VIDEO" || mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO") return "gen4_turbo";
  if (mode === "VIDEO_TO_VIDEO" || mode === "VIDEO_ENHANCEMENT") return "gen4.5";
  return "gen4.5";
}

/** Real Runway Developer API adapter. Network I/O only after VIDEO_AI_PROVIDER_APPROVED=true. */
export function createRunwayVideoProvider(environment: EnvMap = process.env, fetchImpl: typeof fetch = fetch): VideoGenerationProvider | null {
  const apiKey = environment.VIDEO_AI_API_KEY?.trim() || environment.RUNWAY_API_KEY?.trim();
  if (!apiKey) return null;
  const baseUrl = (environment.VIDEO_AI_BASE_URL?.trim() || "https://api.dev.runwayml.com").replace(/\/$/, "");

  async function runwayFetch(path: string, init?: RequestInit) {
    requireApproval("VIDEO_AI_PROVIDER_APPROVED", "Runway video generation", environment);
    const response = await fetchImpl(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "X-Runway-Version": RUNWAY_VERSION,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    const text = await response.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (!response.ok) {
      const message = typeof body === "object" && body && "error" in body ? JSON.stringify((body as { error: unknown }).error) : text.slice(0, 500);
      throw new Error(`Runway API ${response.status}: ${message || response.statusText}`);
    }
    return body as Record<string, unknown>;
  }

  return {
    id: "runway-dev",
    label: "Runway Developer API",
    capabilities: {
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "VIDEO_TO_VIDEO", "VIDEO_ENHANCEMENT", "PRODUCT_IMAGE_TO_MARKETING_VIDEO", "CLIP_TO_VIDEO"],
      aspectRatios: ["9:16", "16:9", "1:1", "4:5"],
      resolutions: ["HD", "FULL_HD"],
      maxDurationSeconds: 10,
      voiceLanguages: [],
      voiceGenders: [],
      presenterStyles: ["runway-avatar"],
      supportsCancellation: true,
    },
    async submit(input) {
      const model = modelFor(input.mode, environment);
      const path = endpointFor(input.mode);
      const duration = Math.min(10, Math.max(2, Math.round(input.durationSeconds)));
      const i2v = path === "/v1/image_to_video" ? parseImageToVideoGenerationPrompt(input.prompt) : null;
      const promptText = (i2v
        ? [i2v.prompt, i2v.motionDescription, i2v.cameraMovement && i2v.cameraMovement !== "static" ? `Camera: ${i2v.cameraMovement}` : ""].filter(Boolean).join(". ")
        : input.prompt).slice(0, 1000);
      const body: Record<string, unknown> = {
        model,
        promptText,
        ratio: ratioFor(input.aspectRatio, input.resolution),
        duration,
      };
      if (path === "/v1/image_to_video") {
        const imageUri = input.sourceAssetIds[0];
        if (!imageUri) throw new Error("Image-to-video requires a source image asset URI or data URI in sourceAssetIds[0].");
        body.promptImage = imageUri.startsWith("http") || imageUri.startsWith("data:")
          ? [{ uri: imageUri, position: "first" }]
          : imageUri;
      }
      if (path === "/v1/video_to_video") {
        const videoUri = input.sourceAssetIds[0];
        if (!videoUri) throw new Error("Video-to-video requires a source video reference in sourceAssetIds[0].");
        body.videoUri = videoUri;
      }
      const created = await runwayFetch(path, { method: "POST", body: JSON.stringify(body) });
      const id = typeof created.id === "string" ? created.id : "";
      if (!id) throw new Error("Runway did not return a task id.");
      return { providerJobId: id };
    },
    async getJob(providerJobId) {
      const task = await runwayFetch(`/v1/tasks/${encodeURIComponent(providerJobId)}`);
      const status = String(task.status ?? "").toUpperCase();
      const state: VideoGenerationJobSnapshot["state"] =
        status === "SUCCEEDED" ? "SUCCEEDED"
          : status === "FAILED" ? "FAILED"
            : status === "CANCELLED" ? "CANCELLED"
              : status === "RUNNING" || status === "THROTTLED" ? "RUNNING"
                : "QUEUED";
      const progress = typeof task.progress === "number" ? Math.round(task.progress * (task.progress <= 1 ? 100 : 1)) : null;
      return { providerJobId, state, progress, safeMessage: typeof task.failure === "string" ? task.failure : undefined };
    },
    async cancel(providerJobId) {
      await runwayFetch(`/v1/tasks/${encodeURIComponent(providerJobId)}`, { method: "DELETE" });
    },
    async readOutput(providerJobId) {
      const task = await runwayFetch(`/v1/tasks/${encodeURIComponent(providerJobId)}`);
      const output = Array.isArray(task.output) ? task.output : [];
      const url = typeof output[0] === "string" ? output[0] : (output[0] && typeof output[0] === "object" && "uri" in (output[0] as object) ? String((output[0] as { uri: string }).uri) : "");
      if (!url) throw new Error("Runway task has no downloadable output yet.");
      requireApproval("VIDEO_AI_PROVIDER_APPROVED", "Runway output download", environment);
      const response = await fetchImpl(url);
      if (!response.ok || !response.body) throw new Error(`Runway output download failed (${response.status}).`);
      return response.body as unknown as AsyncIterable<Uint8Array>;
    },
  } satisfies VideoGenerationProvider;
}
