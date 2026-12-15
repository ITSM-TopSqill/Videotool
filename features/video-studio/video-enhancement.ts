import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { getLocalRendererBinaries } from "@/features/ai-video/local-renderer";

export type ConventionalEnhancementOptions = {
  inputPath: string;
  outputPath: string;
  /** Target long-edge pixels for conventional scale upscale (e.g. 1280, 1920). */
  targetLongEdge?: number;
  denoise?: boolean;
  /** Raise frame rate with FFmpeg minterpolate — conventional, not neural RIFE. */
  interpolateToFps?: number | null;
  signal?: AbortSignal;
};

export type ConventionalEnhancementResult = {
  outputPath: string;
  assemblyKind: "conventional-ffmpeg-enhancement";
  disclaimer: string;
  filtersApplied: string[];
};

const DISCLAIMER =
  "Conventional FFmpeg enhancement (scale / hqdn3d / minterpolate). This is not AI restoration, not neural upscaling, and not generative enhancement.";

/**
 * Applies conventional media filters to an existing video file.
 * Distinct from VIDEO_ENHANCEMENT AI adapter routes which remain approval-gated.
 */
export async function enhanceVideoWithConventionalFfmpeg(options: ConventionalEnhancementOptions): Promise<ConventionalEnhancementResult> {
  const inputPath = path.resolve(options.inputPath);
  const outputPath = path.resolve(options.outputPath);
  await mkdir(path.dirname(outputPath), { recursive: true });
  const filters: string[] = [];
  const longEdge = Math.max(320, Math.min(3840, Math.floor(options.targetLongEdge ?? 1280)));
  filters.push(`scale='if(gt(iw,ih),${longEdge},-2)':'if(gt(iw,ih),-2,${longEdge})':flags=lanczos`);
  if (options.denoise !== false) filters.push("hqdn3d=1.5:1.5:6:6");
  if (options.interpolateToFps && options.interpolateToFps >= 24 && options.interpolateToFps <= 60) {
    filters.push(`minterpolate=fps=${Math.floor(options.interpolateToFps)}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1`);
  }
  filters.push("format=yuv420p");

  const { ffmpeg } = getLocalRendererBinaries();
  const args = [
    "-hide_banner", "-y",
    "-i", inputPath,
    "-vf", filters.join(","),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
    "-c:a", "aac", "-b:a", "128k",
    "-movflags", "+faststart",
    outputPath,
  ];

  await new Promise<void>((resolve, reject) => {
    const child = spawn(ffmpeg, args, { windowsHide: true });
    let stderr = "";
    child.stderr.on("data", (chunk: Buffer) => { stderr += chunk.toString("utf8"); });
    const onAbort = () => {
      child.kill("SIGKILL");
      reject(new Error("Conventional enhancement was cancelled."));
    };
    if (options.signal) {
      if (options.signal.aborted) onAbort();
      else options.signal.addEventListener("abort", onAbort, { once: true });
    }
    child.on("error", reject);
    child.on("close", (code) => {
      if (options.signal) options.signal.removeEventListener("abort", onAbort);
      if (code === 0) resolve();
      else reject(new Error(`Conventional enhancement failed (exit ${code}). ${stderr.slice(-800)}`));
    });
  });

  return {
    outputPath,
    assemblyKind: "conventional-ffmpeg-enhancement",
    disclaimer: DISCLAIMER,
    filtersApplied: filters,
  };
}

export function describeVideoEnhancementPaths() {
  return {
    conventional: {
      available: true,
      filters: ["scale(lanczos)", "hqdn3d", "minterpolate(optional)"],
      disclaimer: DISCLAIMER,
    },
    ai: {
      available: false,
      message: "Neural upscale / denoise / interpolation adapters are catalogued but require GPU + weight approval (or optional paid APIs). Not executed.",
      catalogIds: ["real-esrgan-style-upscale", "rife-style-interpolation"],
    },
  };
}
