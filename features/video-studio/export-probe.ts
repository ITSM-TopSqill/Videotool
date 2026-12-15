/**
 * Probe exported media with ffprobe for QA scorecards.
 * Never marks Quality Verified from fixtures alone — callers must set human gates.
 *
 * Layers:
 * A — Automated technical validation (codec, dims, fps, duration, hash, stream presence)
 * B — Automated visual/audio quality signals (black/freeze/silence/clip/sync heuristics)
 * C — Human quality assessment (never invented here)
 */

import { createHash } from "node:crypto";
import { execFile as execFileCallback } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import { promisify } from "node:util";
import { getLocalRendererBinaries } from "@/features/ai-video/local-renderer";
import type { ProbeEvidence } from "./quality-scorecards";
import { analyzeMediaQcSignals, type MediaQcSignals } from "./media-qc";

const execFile = promisify(execFileCallback);

export type ExportProbeLayers = {
  A_technical: {
    videoStreamOk: boolean;
    audioStreamOk: boolean | null;
    resolutionOk: boolean;
    aspectRatio: string | null;
    frameRateOk: boolean;
    durationOk: boolean | null;
    hashOk: boolean;
    integrityOk: boolean;
  };
  B_av_signals: MediaQcSignals;
  C_human: {
    status: "not_evaluated";
    notice: string;
  };
};

export type ExportProbeRecord = {
  probedAt: string;
  filePath: string;
  sha256: string;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  durationSeconds: number | null;
  fps: number | null;
  videoCodec: string | null;
  audioCodec: string | null;
  hasAudio: boolean;
  meanFrameDiff: number | null;
  stillMasqueradeSuspected: boolean | null;
  technicalOk: boolean;
  automatedOnly: true;
  honesty: string;
  probe: ProbeEvidence;
  layers: ExportProbeLayers;
};

function parseFps(raw: string | undefined): number | null {
  if (!raw) return null;
  if (raw.includes("/")) {
    const [a, b] = raw.split("/");
    const num = Number(a);
    const den = Number(b);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) return num / den;
  }
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * Optional cheap still-masquerade heuristic via ffmpeg scene score sampling.
 * Returns null when ffmpeg cannot sample (caller keeps not_evaluated).
 */
async function estimateMeanFrameDiff(ffmpeg: string, filePath: string): Promise<number | null> {
  try {
    const result = await execFile(
      ffmpeg,
      ["-hide_banner", "-i", filePath, "-vf", "select=not(mod(n\\,5)),freezedetect=n=0.003:d=0.5", "-f", "null", "-"],
      { timeout: 45000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 },
    );
    const text = `${result.stdout}\n${result.stderr}`;
    const freezes = (text.match(/lavfi\.freezedetect\.freeze_start/g) || []).length;
    // Heuristic only: many freeze events → suspect still masquerade.
    if (freezes >= 3) return 0.005;
    if (freezes === 0) return 0.05;
    return 0.02;
  } catch {
    return null;
  }
}

export async function probeExportMedia(input: {
  filePath: string;
  requestedDurationSeconds?: number;
  photographicI2vSource?: boolean | null;
  checkpointId?: string;
  seed?: number | null;
  attentionBackend?: string;
  ffprobePath?: string;
  ffmpegPath?: string;
  /** When true, skip motion heuristic (faster unit tests). */
  skipMotionHeuristic?: boolean;
  /** When true, skip Layer B black/silence/clip analysis. */
  skipAvSignals?: boolean;
  captionCues?: Array<{ startSeconds: number; endSeconds: number; text: string }>;
  missingMediaRefs?: string[];
  expectAudio?: boolean;
}): Promise<ExportProbeRecord> {
  const binaries = getLocalRendererBinaries();
  const ffprobe = input.ffprobePath || binaries.ffprobe;
  const ffmpeg = input.ffmpegPath || binaries.ffmpeg;
  const filePath = input.filePath;
  const bytes = await readFile(filePath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const fileSizeBytes = (await stat(filePath)).size;
  const probed = await execFile(
    ffprobe,
    ["-v", "error", "-show_entries", "format=duration,size:stream=index,codec_type,codec_name,width,height,avg_frame_rate", "-of", "json", filePath],
    { timeout: 20000, windowsHide: true },
  );
  const info = JSON.parse(probed.stdout) as {
    format?: { duration?: string; size?: string };
    streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; avg_frame_rate?: string }>;
  };
  const video = info.streams?.find((stream) => stream.codec_type === "video");
  const audio = info.streams?.find((stream) => stream.codec_type === "audio");
  const durationSeconds = Number(info.format?.duration);
  const fps = parseFps(video?.avg_frame_rate);
  const meanFrameDiff = input.skipMotionHeuristic ? null : await estimateMeanFrameDiff(ffmpeg, filePath);
  const stillMasqueradeSuspected = meanFrameDiff === null ? null : meanFrameDiff < 0.01;
  const technicalOk = Boolean(
    video
    && video.width
    && video.height
    && Number.isFinite(durationSeconds)
    && durationSeconds > 0
    && fps
    && fileSizeBytes > 128
    && sha256.length === 64,
  );
  const durationOk = input.requestedDurationSeconds === undefined || !Number.isFinite(durationSeconds)
    ? null
    : Math.abs(durationSeconds - input.requestedDurationSeconds) <= Math.max(0.5, input.requestedDurationSeconds * 0.1);
  const avSignals = await analyzeMediaQcSignals({
    filePath,
    width: video?.width,
    height: video?.height,
    hasAudio: Boolean(audio),
    hasVideo: Boolean(video),
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
    ffmpegPath: ffmpeg,
    ffprobePath: ffprobe,
    captionCues: input.captionCues,
    missingMediaRefs: input.missingMediaRefs,
    skipHeavy: Boolean(input.skipAvSignals || input.skipMotionHeuristic),
  });
  if (!input.skipMotionHeuristic && avSignals.frozenFrameEvents !== null) {
    // Prefer freeze count from Layer B when available.
  }
  const probe: ProbeEvidence = {
    width: video?.width || undefined,
    height: video?.height || undefined,
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : undefined,
    fps: fps || undefined,
    codec: video?.codec_name || undefined,
    sha256,
    requestedDurationSeconds: input.requestedDurationSeconds,
    meanFrameDiff: meanFrameDiff ?? undefined,
    stillMasqueradeSuspected: stillMasqueradeSuspected ?? undefined,
    photographicI2vSource: input.photographicI2vSource,
    checkpointId: input.checkpointId,
    seed: input.seed,
    attentionBackend: input.attentionBackend,
    blackFrameRatio: avSignals.blackFrameRatio ?? undefined,
    silenceRatio: avSignals.silenceRatio ?? undefined,
    clippingSuspected: avSignals.clippingSuspected ?? undefined,
    frozenFrameEvents: avSignals.frozenFrameEvents ?? undefined,
    aspectRatio: avSignals.aspectRatio ?? undefined,
    avStartDeltaMs: avSignals.avStartDeltaMs ?? undefined,
    subtitleTimingIssues: avSignals.subtitleTimingIssues,
    missingMediaRefs: avSignals.missingMediaRefs,
  };
  const layers: ExportProbeLayers = {
    A_technical: {
      videoStreamOk: Boolean(video && video.codec_name),
      audioStreamOk: input.expectAudio === false ? null : Boolean(audio && audio.codec_name),
      resolutionOk: Boolean(video?.width && video?.height),
      aspectRatio: avSignals.aspectRatio,
      frameRateOk: Boolean(fps && fps > 0),
      durationOk,
      hashOk: sha256.length === 64 && fileSizeBytes > 128,
      integrityOk: technicalOk,
    },
    B_av_signals: avSignals,
    C_human: {
      status: "not_evaluated",
      notice: "Human visual/audio creative assessment is separate. Automated metadata alone must never produce Quality Verified.",
    },
  };
  return {
    probedAt: new Date().toISOString(),
    filePath,
    sha256,
    fileSizeBytes,
    width: video?.width ?? null,
    height: video?.height ?? null,
    durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : null,
    fps,
    videoCodec: video?.codec_name ?? null,
    audioCodec: audio?.codec_name ?? null,
    hasAudio: Boolean(audio),
    meanFrameDiff,
    stillMasqueradeSuspected,
    technicalOk,
    automatedOnly: true,
    honesty: "Layer A = technical validation. Layer B = automated AV signals (heuristic). Layer C = human assessment (not_evaluated here). Fixture media must never be labeled Quality Verified.",
    probe,
    layers,
  };
}
