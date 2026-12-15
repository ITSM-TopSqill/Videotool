import type { VideoAspectRatio, VideoGenerationMode, VideoGenerationProvider, VideoGenerationJobSnapshot } from "../types";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseImageToVideoGenerationPrompt } from "@/features/video-studio/image-to-video";
import { parseTextToVideoGenerationPrompt } from "@/features/video-studio/text-to-video-prompt";
import { parseVideoToVideoGenerationPrompt } from "@/features/video-studio/video-to-video";
import { requireApproval, type EnvMap } from "./approval";

function modelIdFor(mode: VideoGenerationMode, environment: EnvMap) {
  const override = environment.FAL_VIDEO_MODEL?.trim();
  if (override) return override;
  if (mode === "IMAGE_TO_VIDEO" || mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO") return "minimax/h3-max-turbo/image-to-video";
  if (mode === "VIDEO_TO_VIDEO" || mode === "VIDEO_ENHANCEMENT" || mode === "CLIP_TO_VIDEO") return "kling/v4/video-to-video/edit";
  return "minimax/h3-max-turbo/text-to-video";
}

function aspectFor(aspect: VideoAspectRatio) {
  if (aspect === "9:16" || aspect === "16:9" || aspect === "1:1") return aspect;
  if (aspect === "4:5") return "3:4";
  return "16:9";
}

function resolutionTier(resolution: string) {
  if (resolution === "4K") return "1080p";
  if (resolution === "FULL_HD") return "1080p";
  return "720p";
}

/** Real fal.ai queue adapter (HTTP). Network I/O only after VIDEO_AI_PROVIDER_APPROVED=true. */
export function createFalVideoProvider(environment: EnvMap = process.env, fetchImpl: typeof fetch = fetch, native4k = false): VideoGenerationProvider | null {
  const apiKey = environment.VIDEO_AI_API_KEY?.trim() || environment.FAL_KEY?.trim();
  if (!apiKey) return null;
  const queueBase = (environment.FAL_QUEUE_BASE_URL?.trim() || "https://queue.fal.run").replace(/\/$/, "");
  const jobModel = new Map<string, string>();

  async function falFetch(url: string, init?: RequestInit) {
    requireApproval("VIDEO_AI_PROVIDER_APPROVED", "fal.ai video generation", environment);
    const response = await fetchImpl(url, {
      ...init,
      headers: {
        Authorization: `Key ${apiKey}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
    const text = await response.text();
    let body: unknown = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text }; }
    if (!response.ok) {
      throw new Error(`fal API ${response.status}: ${text.slice(0, 500) || response.statusText}`);
    }
    return body as Record<string, unknown>;
  }

  return {
    id: native4k ? "fal-kling-v3-4k" : "fal-minimax-h3-turbo",
    label: native4k ? "Kling V3 Native 4K via fal" : "fal.ai MiniMax H3 Max Turbo (budget)",
    capabilities: {
      modes: native4k ? ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "PRODUCT_IMAGE_TO_MARKETING_VIDEO"] : ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "VIDEO_TO_VIDEO", "VIDEO_ENHANCEMENT", "PRODUCT_IMAGE_TO_MARKETING_VIDEO", "CLIP_TO_VIDEO"],
      aspectRatios: ["9:16", "16:9", "1:1", "4:5", "3:2"],
      resolutions: native4k ? ["4K"] : ["HD", "FULL_HD"],
      maxDurationSeconds: native4k ? 15 : 30,
      voiceLanguages: [],
      voiceGenders: [],
      presenterStyles: [],
      supportsCancellation: false,
    },
    async submit(input) {
      if (native4k && !["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "PRODUCT_IMAGE_TO_MARKETING_VIDEO"].includes(input.mode)) {
        throw new Error("Kling V3 Native 4K supports text-to-video and image-to-video only.");
      }
      if (native4k && input.durationSeconds < 3) throw new Error("Kling V3 Native 4K clips must be at least 3 seconds.");
      const model = native4k
        ? `fal-ai/kling-video/v3/4k/${input.mode === "TEXT_TO_VIDEO" ? "text-to-video" : "image-to-video"}`
        : modelIdFor(input.mode, environment);
      const i2v = input.mode === "IMAGE_TO_VIDEO" || input.mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO"
        ? parseImageToVideoGenerationPrompt(input.prompt)
        : null;
      const t2v = input.mode === "TEXT_TO_VIDEO" ? parseTextToVideoGenerationPrompt(input.prompt) : null;
      const v2v = input.mode === "VIDEO_TO_VIDEO" || input.mode === "VIDEO_ENHANCEMENT" || input.mode === "CLIP_TO_VIDEO"
        ? parseVideoToVideoGenerationPrompt(input.prompt)
        : null;
      const promptText = i2v
        ? [i2v.prompt, i2v.motionDescription, i2v.cameraMovement && i2v.cameraMovement !== "static" ? `Camera: ${i2v.cameraMovement}` : ""].filter(Boolean).join(". ")
        : t2v
          ? [t2v.prompt, t2v.stylePreset, t2v.cameraMovement ? `Camera: ${t2v.cameraMovement}` : ""].filter(Boolean).join(". ")
          : v2v
            ? [v2v.prompt, `strength:${v2v.transformStrength}`].filter(Boolean).join(". ")
            : input.prompt;
      const isMiniMaxH3 = model.includes("minimax/h3-max-turbo/");
      const duration = Math.min(native4k || isMiniMaxH3 ? 15 : 30, Math.max(native4k ? 3 : 2, Math.round(input.durationSeconds)));
      const payload: Record<string, unknown> = {
        prompt: promptText,
        enable_safety_checker: true,
      };
      if (native4k) {
        payload.duration = String(duration);
        payload.generate_audio = true;
        payload.aspect_ratio = aspectFor(input.aspectRatio);
      } else if (isMiniMaxH3) {
        payload.duration = duration;
        payload.resolution = input.resolution === "HD" ? "768P" : "1080P";
        payload.aspect_ratio = aspectFor(input.aspectRatio);
        payload.prompt_expansion_mode = "disabled";
      } else {
        payload.resolution = resolutionTier(input.resolution);
        payload.aspect_ratio = aspectFor(input.aspectRatio);
        payload.duration = duration;
      }
      const negative = input.negativePrompt || i2v?.negativePrompt || t2v?.negativePrompt || v2v?.negativePrompt;
      if (negative) payload.negative_prompt = negative;
      if (model.includes("image-to-video") && (input.sourceImageUrl || input.sourceAssetIds[0])) {
        let imageUrl = input.sourceImageUrl || input.sourceAssetIds[0]!;
        if (native4k && path.isAbsolute(imageUrl)) {
          const bytes = await readFile(imageUrl);
          const extension = path.extname(imageUrl).toLowerCase();
          const mime = extension === ".png" ? "image/png" : extension === ".webp" ? "image/webp" : "image/jpeg";
          imageUrl = `data:${mime};base64,${Buffer.from(bytes).toString("base64")}`;
        }
        payload[native4k ? "start_image_url" : isMiniMaxH3 ? "image_url" : "start_image_url"] = imageUrl;
      }
      if (model.includes("video-to-video") && input.sourceAssetIds[0]) {
        payload.video_url = input.sourceAssetIds[0];
      }
      const created = await falFetch(`${queueBase}/${model}`, { method: "POST", body: JSON.stringify(payload) });
      const requestId = typeof created.request_id === "string" ? created.request_id : typeof created.requestId === "string" ? created.requestId : "";
      if (!requestId) throw new Error("fal did not return a request_id.");
      jobModel.set(requestId, model);
      return { providerJobId: `${model}::${requestId}` };
    },
    async getJob(providerJobId) {
      const [model, requestId] = splitJobId(providerJobId, jobModel);
      const status = await falFetch(`${queueBase}/${model}/requests/${encodeURIComponent(requestId)}/status`);
      const raw = String(status.status ?? status.state ?? "").toUpperCase();
      const state: VideoGenerationJobSnapshot["state"] =
        raw.includes("COMPLETED") || raw === "OK" ? "SUCCEEDED"
          : raw.includes("FAIL") ? "FAILED"
            : raw.includes("PROGRESS") || raw.includes("IN_PROGRESS") ? "RUNNING"
              : "QUEUED";
      return { providerJobId, state, progress: state === "SUCCEEDED" ? 100 : state === "RUNNING" ? 50 : 5 };
    },
    async cancel() {
      throw new Error("fal queue cancellation is not exposed by this adapter; mark the workspace job cancelled locally.");
    },
    async readOutput(providerJobId) {
      const [model, requestId] = splitJobId(providerJobId, jobModel);
      const result = await falFetch(`${queueBase}/${model}/requests/${encodeURIComponent(requestId)}`);
      const video = result.video && typeof result.video === "object" ? result.video as { url?: string } : null;
      const data = result.data && typeof result.data === "object" ? result.data as { video?: { url?: string } } : null;
      const url = video?.url || data?.video?.url || (typeof result.video === "string" ? result.video : "");
      if (!url) throw new Error("fal result has no video URL yet.");
      requireApproval("VIDEO_AI_PROVIDER_APPROVED", "fal output download", environment);
      const response = await fetchImpl(url);
      if (!response.ok || !response.body) throw new Error(`fal output download failed (${response.status}).`);
      return response.body as unknown as AsyncIterable<Uint8Array>;
    },
  } satisfies VideoGenerationProvider;
}

export function createFalKlingV3Native4kProvider(environment: EnvMap = process.env, fetchImpl: typeof fetch = fetch) {
  return createFalVideoProvider(environment, fetchImpl, true);
}

function splitJobId(providerJobId: string, cache: Map<string, string>): [string, string] {
  const parts = providerJobId.split("::");
  if (parts.length >= 2) return [parts.slice(0, -1).join("::"), parts[parts.length - 1]!];
  const model = cache.get(providerJobId) || "minimax/h3-max-turbo/text-to-video";
  return [model, providerJobId];
}
