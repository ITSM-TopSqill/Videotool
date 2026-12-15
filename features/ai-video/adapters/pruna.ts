import { readFile } from "node:fs/promises";
import path from "node:path";
import type { VideoAspectRatio, VideoGenerationProvider, VideoGenerationJobSnapshot } from "../types";
import { requireApproval, type EnvMap } from "./approval";

type PrunaResult = Record<string, unknown>;

function stringField(value: unknown): string | null {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = stringField(item);
      if (found) return found;
    }
  }
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    for (const key of ["url", "video_url", "generation_url", "output_url"]) {
      const found = stringField(record[key]);
      if (found) return found;
    }
  }
  return null;
}

function outputUrl(value: PrunaResult) {
  const candidate = stringField(value.generation_url) || stringField(value.output_url) || stringField(value.output) || stringField(value.result);
  return candidate ? new URL(candidate, "https://api.pruna.ai").toString() : null;
}

/** Pruna P-Video-2-Pro async adapter. Calls are server-side and require explicit spend approval. */
export function createPrunaVideoProvider(environment: EnvMap = process.env, fetchImpl: typeof fetch = fetch): VideoGenerationProvider | null {
  const apiKey = environment.PRUNA_API_KEY?.trim() || "";
  if (!apiKey) return null;
  const baseUrl = (environment.PRUNA_API_BASE_URL?.trim() || "https://api.pruna.ai").replace(/\/$/, "");
  const model = environment.PRUNA_VIDEO_MODEL?.trim() || "p-video-2-pro";
  const resolution = environment.PRUNA_VIDEO_RESOLUTION?.trim().toLowerCase() || "768p";
  const mode = environment.PRUNA_VIDEO_MODE?.trim().toLowerCase() || "cost";
  const resolutions = new Set(["480p", "768p", "1080p", "2k", "4k"]);
  const modes = new Set(["cost", "speed", "quality"]);
  if (!resolutions.has(resolution)) throw new Error("PRUNA_VIDEO_RESOLUTION must be 480p, 768p, 1080p, 2k, or 4k.");
  if (!modes.has(mode)) throw new Error("PRUNA_VIDEO_MODE must be cost, speed, or quality.");
  const jobUrls = new Map<string, string>();

  async function request(url: string, init: RequestInit = {}): Promise<PrunaResult> {
    requireApproval("VIDEO_AI_PROVIDER_APPROVED", "Pruna video generation", environment);
    const response = await fetchImpl(url, {
      ...init,
      headers: { apikey: apiKey, ...(init.headers ?? {}) },
    });
    const text = await response.text();
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    if (!response.ok) throw new Error(`Pruna API ${response.status}: ${text.slice(0, 500) || response.statusText}`);
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Pruna returned an invalid response.");
    return data as PrunaResult;
  }

  async function uploadImage(source: string) {
    if (/^https:\/\//i.test(source)) return source;
    if (!path.isAbsolute(source)) throw new Error("Pruna image-to-video needs a workspace image file or HTTPS image URL.");
    const bytes = await readFile(source);
    const extension = path.extname(source).toLowerCase();
    const mime = extension === ".png" ? "image/png" : extension === ".webp" ? "image/webp" : "image/jpeg";
    const form = new FormData();
    form.append("content", new Blob([new Uint8Array(bytes)], { type: mime }), path.basename(source));
    const uploaded = await request(`${baseUrl}/v1/files`, { method: "POST", body: form });
    const urls = uploaded.urls && typeof uploaded.urls === "object" ? uploaded.urls as Record<string, unknown> : {};
    const uploadedUrl = stringField(urls.get) || stringField(uploaded.url) || (typeof uploaded.id === "string" ? `${baseUrl}/v1/files/${encodeURIComponent(uploaded.id)}` : null);
    if (!uploadedUrl) throw new Error("Pruna did not return an uploaded image URL.");
    return uploadedUrl;
  }

  return {
    id: "pruna-p-video",
    label: `Pruna P-Video-2-Pro ${resolution.toUpperCase()} ${mode}${resolution === "4k" ? " · upscaled" : ""}`,
    capabilities: {
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "PRODUCT_IMAGE_TO_MARKETING_VIDEO"],
      aspectRatios: ["9:16", "16:9", "1:1", "4:5", "3:2"],
      resolutions: resolution === "4k" ? ["4K"] : resolution === "1080p" ? ["FULL_HD"] : ["HD"],
      maxDurationSeconds: 15,
      voiceLanguages: [], voiceGenders: [], presenterStyles: [], supportsCancellation: false,
    },
    async submit(input) {
      if (!(input.mode === "TEXT_TO_VIDEO" || input.mode === "IMAGE_TO_VIDEO" || input.mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO")) {
        throw new Error("Pruna P-Video currently supports text-to-video and image-to-video only.");
      }
      const sourceImage = input.sourceImageUrl || input.sourceAssetIds[0];
      const image = input.mode === "IMAGE_TO_VIDEO" || input.mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO"
        ? await uploadImage(sourceImage || "")
        : null;
      const inputPayload: Record<string, unknown> = {
        prompt: input.prompt,
        duration: Math.min(15, Math.max(5, Math.round(input.durationSeconds / 5) * 5)),
        resolution,
        mode,
      };
      if (image) inputPayload.image = image;
      if (!image) inputPayload.aspect_ratio = input.aspectRatio as VideoAspectRatio;
      const created = await request(`${baseUrl}/v1/predictions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Model: model },
        body: JSON.stringify({ input: inputPayload }),
      });
      const id = typeof created.id === "string" ? created.id : "";
      if (!id) throw new Error("Pruna did not return a prediction ID.");
      if (typeof created.get_url === "string") jobUrls.set(id, new URL(created.get_url, baseUrl).toString());
      return { providerJobId: id };
    },
    async getJob(providerJobId) {
      const url = jobUrls.get(providerJobId) || `${baseUrl}/v1/predictions/status/${encodeURIComponent(providerJobId)}`;
      const result = await request(url);
      const raw = String(result.status ?? result.state ?? "").toLowerCase();
      const state: VideoGenerationJobSnapshot["state"] =
        raw === "succeeded" || raw === "completed" ? "SUCCEEDED"
          : raw === "failed" || raw === "error" ? "FAILED"
            : raw === "cancelled" || raw === "canceled" ? "CANCELLED"
              : raw === "running" || raw === "processing" ? "RUNNING"
                : "QUEUED";
      const progress = typeof result.progress === "number" ? Math.max(0, Math.min(100, Math.round(result.progress))) : state === "SUCCEEDED" ? 100 : null;
      const output = outputUrl(result);
      if (output) jobUrls.set(`${providerJobId}:output`, output);
      return { providerJobId, state, progress, safeMessage: typeof result.error === "string" ? result.error.slice(0, 300) : undefined };
    },
    async cancel() { throw new Error("Pruna prediction cancellation is not available through this adapter."); },
    async readOutput(providerJobId) {
      let url = jobUrls.get(`${providerJobId}:output`);
      if (!url) {
        const statusUrl = jobUrls.get(providerJobId) || `${baseUrl}/v1/predictions/status/${encodeURIComponent(providerJobId)}`;
        url = outputUrl(await request(statusUrl)) || undefined;
      }
      if (!url) throw new Error("Pruna prediction succeeded but has no video URL yet.");
      requireApproval("VIDEO_AI_PROVIDER_APPROVED", "Pruna output download", environment);
      const response = await fetchImpl(url, { headers: { apikey: apiKey } });
      if (!response.ok || !response.body) throw new Error(`Pruna video download failed (${response.status}).`);
      return response.body as unknown as AsyncIterable<Uint8Array>;
    },
  } satisfies VideoGenerationProvider;
}
