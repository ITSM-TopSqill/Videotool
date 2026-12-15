import { readFile } from "node:fs/promises";
import { randomInt, randomUUID } from "node:crypto";
import sharp from "sharp";

export type ImageProviderStatus = { configured: boolean; available: boolean; providerId: "local-comfyui" | null; label: string | null; supportsImageToImage: boolean; message: string };
export type ImageGenerationRequest = { prompt: string; negativePrompt?: string; width: number; height: number; seed?: number; source?: { bytes: Uint8Array; mimeType: string; filename: string }; onProgress?: (percent: number) => void };
export type GeneratedImage = { bytes: Uint8Array; mimeType: "image/png"; seed: number };
type Env = Partial<NodeJS.ProcessEnv>;

function localBaseUrl(environment: Env): URL | null {
  const raw = environment.AI_IMAGE_PROVIDER_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (!(["localhost", "127.0.0.1", "::1", "[::1]"].includes(url.hostname)) || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    return new URL(`${url.origin}${url.pathname.replace(/\/$/, "")}/`);
  } catch { return null; }
}
async function workflowTemplate(environment: Env) {
  const file = environment.AI_IMAGE_WORKFLOW_PATH?.trim();
  if (!file) return null;
  try {
    const raw = await readFile(file, "utf8");
    if (Buffer.byteLength(raw) > 2_000_000) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    if (!["{{PROMPT}}", "{{WIDTH}}", "{{HEIGHT}}", "{{SEED}}"].every((token) => raw.includes(token))) return null;
    return parsed as Record<string, unknown>;
  } catch { return null; }
}
export async function resolveImageProviderStatus(environment: Env = process.env, fetcher: typeof fetch = fetch): Promise<ImageProviderStatus> {
  if (environment.AI_IMAGE_PROVIDER !== "local-comfyui") return { configured: false, available: false, providerId: null, label: null, supportsImageToImage: false, message: "No image-generation provider is configured. You can create editable layouts from workspace images and export them locally." };
  const base = localBaseUrl(environment);
  const workflow = await workflowTemplate(environment);
  if (!base || !workflow) return { configured: true, available: false, providerId: "local-comfyui", label: "Local ComfyUI", supportsImageToImage: false, message: "Local image generation is selected but not ready. Set a loopback ComfyUI URL and a valid workflow file with prompt, width, height, and seed placeholders." };
  try {
    const response = await fetcher(new URL("system_stats", base), { signal: AbortSignal.timeout(2000), cache: "no-store" });
    if (!response.ok) throw new Error("Unavailable");
    return { configured: true, available: true, providerId: "local-comfyui", label: "Local ComfyUI", supportsImageToImage: JSON.stringify(workflow).includes("{{INPUT_IMAGE}}"), message: "The loopback ComfyUI server is reachable and a workflow file is configured. Its model graph is confirmed only when a generation job succeeds." };
  } catch { return { configured: true, available: false, providerId: "local-comfyui", label: "Local ComfyUI", supportsImageToImage: JSON.stringify(workflow).includes("{{INPUT_IMAGE}}"), message: "The configured local ComfyUI server could not be reached. No image was generated." }; }
}
function substitute(value: unknown, values: Record<string, string | number>): unknown {
  if (typeof value === "string") return value.replace(/\{\{([A-Z_]+)\}\}/g, (marker, key: string) => key in values ? String(values[key]) : marker);
  if (Array.isArray(value)) return value.map((item) => substitute(item, values));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, item]) => [key, substitute(item, values)]));
  return value;
}
export function parseComfyProgressEvent(raw: string, promptId: string): number | null {
  try {
    const message = JSON.parse(raw) as { type?: string; data?: { prompt_id?: string; value?: number; max?: number; node?: string | null } };
    const data = message.data;
    if (!data || (data.prompt_id && data.prompt_id !== promptId)) return null;
    if (message.type === "progress" && typeof data.value === "number" && typeof data.max === "number" && data.max > 0) return Math.max(0, Math.min(100, Math.round(data.value / data.max * 100)));
    if (message.type === "executing" && data.prompt_id === promptId && data.node === null) return 99;
  } catch { /* Ignore malformed or unrelated provider events. */ }
  return null;
}
export async function generateComfyImage(request: ImageGenerationRequest, environment: Env = process.env, fetcher: typeof fetch = fetch): Promise<GeneratedImage> {
  const base = localBaseUrl(environment);
  const workflow = await workflowTemplate(environment);
  if (environment.AI_IMAGE_PROVIDER !== "local-comfyui" || !base || !workflow) throw new Error("Image generation is unavailable. Configure a verified local ComfyUI workflow first.");
  if (!Number.isInteger(request.width) || !Number.isInteger(request.height) || request.width < 256 || request.height < 256 || request.width > 4096 || request.height > 4096) throw new Error("Choose supported image dimensions.");
  let inputImage = "";
  if (request.source) {
    if (!JSON.stringify(workflow).includes("{{INPUT_IMAGE}}")) throw new Error("The selected local workflow does not support reference images.");
    const form = new FormData();
    const imageBytes = Uint8Array.from(request.source.bytes).buffer;
    form.set("image", new Blob([imageBytes], { type: request.source.mimeType }), request.source.filename.slice(0, 100));
    form.set("type", "input"); form.set("overwrite", "false");
    const uploaded = await fetcher(new URL("upload/image", base), { method: "POST", body: form, signal: AbortSignal.timeout(30_000) });
    if (!uploaded.ok) throw new Error("The local provider could not accept the reference image.");
    const upload = await uploaded.json() as { name?: string; subfolder?: string };
    if (!upload.name || /[\\\u0000-\u001f]/.test(upload.name) || (upload.subfolder && /(^|\/)\.\.(\/|$)/.test(upload.subfolder))) throw new Error("The local provider returned invalid reference-image metadata.");
    inputImage = [upload.subfolder, upload.name].filter(Boolean).join("/");
  }
  const seed = request.seed ?? randomInt(0, 2 ** 31 - 1);
  const promptGraph = substitute(workflow, { PROMPT: request.prompt, NEGATIVE_PROMPT: request.negativePrompt ?? "", WIDTH: request.width, HEIGHT: request.height, SEED: seed, INPUT_IMAGE: inputImage });
  const clientId = randomUUID();
  const queued = await fetcher(new URL("prompt", base), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: promptGraph, client_id: clientId }), signal: AbortSignal.timeout(30_000) });
  if (!queued.ok) throw new Error("The local provider rejected the generation workflow.");
  const job = await queued.json() as { prompt_id?: string };
  if (!job.prompt_id || !/^[\w-]{1,128}$/.test(job.prompt_id)) throw new Error("The local provider did not return a valid job identifier.");
  let closeProgressSocket: () => void = () => {};
  if (fetcher === fetch && typeof WebSocket !== "undefined" && request.onProgress) {
    try {
      const socketUrl = new URL("ws", base); socketUrl.protocol = base.protocol === "https:" ? "wss:" : "ws:"; socketUrl.searchParams.set("clientId", clientId);
      const socket = new WebSocket(socketUrl);
      const closeTimer = setTimeout(() => socket.close(), 130_000); closeTimer.unref?.();
      closeProgressSocket = () => { clearTimeout(closeTimer); socket.close(); };
      socket.addEventListener("message", (event) => {
        if (typeof event.data !== "string") return;
        const percent = parseComfyProgressEvent(event.data, job.prompt_id!);
        if (percent !== null) request.onProgress?.(percent);
      });
      socket.addEventListener("error", () => closeProgressSocket());
    } catch { /* History polling remains the source of completion if WebSocket progress is unavailable. */ }
  }
  request.onProgress?.(1);
  let output: { filename: string; subfolder?: string; type?: string } | undefined;
  for (let attempt = 0; attempt < 120; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const response = await fetcher(new URL(`history/${encodeURIComponent(job.prompt_id)}`, base), { signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!response.ok) throw new Error("The local provider job status could not be read.");
    const history = await response.json() as Record<string, { outputs?: Record<string, { images?: Array<{ filename?: string; subfolder?: string; type?: string }> }> }>;
    const entry = history[job.prompt_id];
    const images = Object.values(entry?.outputs ?? {}).flatMap((item) => item.images ?? []);
    const candidate = images.find((image) => image.filename && image.type === "output");
    if (candidate?.filename) output = { filename: candidate.filename, ...(candidate.subfolder ? { subfolder: candidate.subfolder } : {}), ...(candidate.type ? { type: candidate.type } : {}) };
    if (output) break;
  }
  if (!output?.filename || /[\\/\u0000-\u001f]/.test(output.filename) || (output.subfolder && /(^|\/)\.\.(\/|$)/.test(output.subfolder))) throw new Error("The local provider did not finish with a safe image output.");
  closeProgressSocket(); request.onProgress?.(99);
  const params = new URLSearchParams({ filename: output.filename, subfolder: output.subfolder ?? "", type: "output" });
  const imageResponse = await fetcher(new URL(`view?${params.toString()}`, base), { signal: AbortSignal.timeout(60_000), cache: "no-store" });
  if (!imageResponse.ok || !imageResponse.headers.get("content-type")?.toLowerCase().startsWith("image/png")) throw new Error("The local provider returned an unsupported image format.");
  const bytes = new Uint8Array(await imageResponse.arrayBuffer());
  if (!bytes.length || bytes.length > 100 * 1024 * 1024 || bytes[0] !== 0x89 || Buffer.from(bytes.subarray(1, 4)).toString() !== "PNG") throw new Error("The local provider output failed image validation.");
  const validated = await sharp(Buffer.from(bytes), { failOn: "error", limitInputPixels: 16_000_000 }).png().toBuffer({ resolveWithObject: true }).catch(() => { throw new Error("The local provider output is a malformed PNG image."); });
  if (validated.info.width !== request.width || validated.info.height !== request.height) throw new Error("The local provider returned an image with unexpected dimensions.");
  request.onProgress?.(100);
  return { bytes: validated.data, mimeType: "image/png", seed };
}
