import { execFile as execFileCallback } from "node:child_process";
import { existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { VideoProviderCapabilities, VideoProviderStatus, VideoResolution } from "./types";

const execFile = promisify(execFileCallback);
let cached: { expires: number; value: VideoProviderStatus } | undefined;
const baseResolutions = ["HD", "FULL_HD"] as const;

/** Prefer an explicitly configured tool, then the verified project-local setup, then PATH. */
/** Accepts partial env maps in unit tests without requiring a full ProcessEnv. */
export type RendererEnvMap = NodeJS.ProcessEnv | Record<string, string | undefined>;

export function getLocalRendererBinaries(environment: RendererEnvMap = process.env, workingDirectory = process.cwd()) {
  const bundledDirectory = path.join(workingDirectory, ".tools", "ffmpeg", "ffmpeg-9.0.2-essentials_build", "bin");
  const bundledFfmpeg = path.join(bundledDirectory, "ffmpeg.exe");
  const bundledFfprobe = path.join(bundledDirectory, "ffprobe.exe");
  return {
    ffmpeg: environment.FFMPEG_PATH?.trim() || (existsSync(bundledFfmpeg) ? bundledFfmpeg : "ffmpeg"),
    ffprobe: environment.FFPROBE_PATH?.trim() || (existsSync(bundledFfprobe) ? bundledFfprobe : "ffprobe"),
  };
}

/** Uses an explicitly chosen font or a common system sans-serif without bundling licensed fonts. */
export function getLocalVideoFontFile(environment: RendererEnvMap = process.env, platform = process.platform): string | null {
  const configured = environment.FFMPEG_FONT_PATH?.trim();
  if (configured && existsSync(configured)) return configured;
  const candidates = platform === "win32"
    ? ["C:\\Windows\\Fonts\\segoeuib.ttf", "C:\\Windows\\Fonts\\arialbd.ttf"]
    : platform === "darwin"
      ? ["/System/Library/Fonts/Supplemental/Arial Bold.ttf", "/System/Library/Fonts/Supplemental/Verdana Bold.ttf"]
      : ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

/**
 * Honest local limits: advertise only durations/resolutions that have been measured successfully
 * on this class of hardware (or explicitly verified via env after a successful export inspection).
 * Default max duration is 120s on machines with under 12 GiB RAM; 4K requires both ENABLE and VERIFIED.
 */
export function resolveLocalRendererCapabilityLimits(environment: RendererEnvMap = process.env, totalMemoryBytes = os.totalmem()) {
  const lowMemoryHost = totalMemoryBytes > 0 && totalMemoryBytes < 12 * 1024 * 1024 * 1024;
  const defaultMax = lowMemoryHost ? 120 : 300;
  const configuredMax = Number(environment.FFMPEG_VERIFIED_MAX_DURATION_SECONDS ?? defaultMax);
  const maxDurationSeconds = Number.isFinite(configuredMax)
    ? Math.max(10, Math.min(1800, Math.floor(configuredMax)))
    : defaultMax;
  const fourKEnabled = environment.FFMPEG_ENABLE_4K === "true";
  const fourKVerified = environment.FFMPEG_VERIFIED_4K === "true";
  const resolutions: VideoResolution[] = fourKEnabled && fourKVerified
    ? [...baseResolutions, "4K"]
    : [...baseResolutions];
  return {
    maxDurationSeconds,
    resolutions,
    fourKEnabled,
    fourKVerified,
    lowMemoryHost,
    totalMemoryBytes,
  };
}

/** Detects only a real local FFmpeg + ffprobe installation; no network or provider calls are made. */
export async function resolveLocalRendererStatus(environment: RendererEnvMap = process.env, force = false): Promise<VideoProviderStatus> {
  if (!force && cached && cached.expires > Date.now()) return cached.value;
  const { ffmpeg, ffprobe } = getLocalRendererBinaries(environment);
  try {
    const [version, , encoders, filters] = await Promise.all([
      execFile(ffmpeg, ["-version"], { timeout: 5000, windowsHide: true }),
      execFile(ffprobe, ["-version"], { timeout: 5000, windowsHide: true }),
      execFile(ffmpeg, ["-hide_banner", "-encoders"], { timeout: 10000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }),
      execFile(ffmpeg, ["-hide_banner", "-filters"], { timeout: 10000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }),
    ]);
    const versionLine = version.stdout.split(/\r?\n/, 1)[0]?.trim() || "FFmpeg";
    const hasH264 = /\blibx264\b/i.test(encoders.stdout);
    if (!hasH264) throw new Error("The installed FFmpeg does not report an H.264 encoder required for MP4 output.");
    if (!/\bdrawtext\b/.test(filters.stdout)) throw new Error("The installed FFmpeg is missing the drawtext filter required for titles and captions.");
    const limits = resolveLocalRendererCapabilityLimits(environment);
    const capabilities: VideoProviderCapabilities = {
      providerId: "local-ffmpeg",
      label: "Local FFmpeg renderer",
      resolutions: limits.resolutions,
      aspectRatios: ["9:16", "16:9", "1:1", "4:5", "3:2"],
      maxDurationSeconds: limits.maxDurationSeconds,
      voiceLanguages: [],
      voiceGenders: [],
      canRenderVideo: true,
      supportsResume: false,
      supportsCancellation: true,
    };
    const gateNotes: string[] = [];
    if (limits.lowMemoryHost) {
      gateNotes.push(`Host RAM is about ${(limits.totalMemoryBytes / (1024 ** 3)).toFixed(1)} GiB; verified conventional exports are gated to ${limits.maxDurationSeconds}s unless FFMPEG_VERIFIED_MAX_DURATION_SECONDS is raised after a measured successful long export.`);
    } else {
      gateNotes.push(`Verified conventional duration gate is ${limits.maxDurationSeconds}s (raise FFMPEG_VERIFIED_MAX_DURATION_SECONDS only after inspecting a successful longer MP4).`);
    }
    if (limits.fourKEnabled && !limits.fourKVerified) {
      gateNotes.push("FFMPEG_ENABLE_4K is set, but 4K is not advertised until FFMPEG_VERIFIED_4K=true after a successful 4K output inspection.");
    } else if (!limits.fourKVerified) {
      gateNotes.push("4K is not advertised on this host; enable only after measuring a successful 4K export and setting FFMPEG_VERIFIED_4K=true.");
    }
    const value: VideoProviderStatus = {
      configured: true,
      providerId: capabilities.providerId,
      label: capabilities.label,
      capabilities,
      message: `${versionLine}; ffprobe is available. Local rendering assembles supplied media only. It does not generate AI video, speech, or images. ${gateNotes.join(" ")}`,
    };
    cached = { expires: Date.now() + 30_000, value };
    return value;
  } catch (error) {
    const detail = error instanceof Error && (error.message.includes("H.264") || error.message.includes("drawtext"))
      ? " The installed build is missing a required encoder or title/caption filter."
      : "";
    const value: VideoProviderStatus = {
      configured: false, providerId: null, label: null, capabilities: null,
      message: `Local video rendering is unavailable. Install FFmpeg with an H.264 encoder and ffprobe, then set FFMPEG_PATH and FFPROBE_PATH if they are not on PATH.${detail}`,
    };
    cached = { expires: Date.now() + 10_000, value };
    return value;
  }
}

export function clearLocalRendererStatusCache() { cached = undefined; }
