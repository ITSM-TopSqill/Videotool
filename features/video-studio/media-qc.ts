/**
 * Automated media quality signals (Layer B) derived from FFmpeg/ffprobe.
 * These are heuristic signals — never a professional quality score by themselves.
 */

import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { getLocalRendererBinaries } from "@/features/ai-video/local-renderer";

const execFile = promisify(execFileCallback);

export type MediaQcSignals = {
  blackFrameRatio: number | null;
  frozenFrameEvents: number | null;
  silenceRatio: number | null;
  clippingSuspected: boolean | null;
  aspectRatio: string | null;
  audioPresent: boolean;
  videoPresent: boolean;
  avStartDeltaMs: number | null;
  subtitleTimingIssues: string[];
  missingMediaRefs: string[];
  layer: "B_av_signals";
  honesty: string;
};

function parseRatio(width: number | null, height: number | null): string | null {
  if (!width || !height) return null;
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(width, height);
  return `${width / d}:${height / d}`;
}

export function evaluateSubtitleTiming(input: {
  cues: Array<{ startSeconds: number; endSeconds: number; text: string }>;
  mediaDurationSeconds: number | null;
}): string[] {
  const issues: string[] = [];
  if (!input.cues.length) return issues;
  for (let index = 0; index < input.cues.length; index += 1) {
    const cue = input.cues[index]!;
    if (cue.endSeconds <= cue.startSeconds) {
      issues.push(`Cue ${index + 1}: end must be after start.`);
    }
    if (cue.startSeconds < 0) issues.push(`Cue ${index + 1}: negative start.`);
    if (input.mediaDurationSeconds !== null && cue.endSeconds > input.mediaDurationSeconds + 0.25) {
      issues.push(`Cue ${index + 1}: extends past media duration.`);
    }
    const prev = input.cues[index - 1];
    if (prev && cue.startSeconds + 0.001 < prev.endSeconds) {
      issues.push(`Cue ${index + 1}: overlaps previous cue.`);
    }
  }
  return issues;
}

/**
 * Run Layer B automated visual/audio quality signals on an export file.
 * Returns null-ish fields when a measurement cannot be made.
 */
export async function analyzeMediaQcSignals(input: {
  filePath: string;
  width?: number | null;
  height?: number | null;
  hasAudio?: boolean;
  hasVideo?: boolean;
  durationSeconds?: number | null;
  ffmpegPath?: string;
  ffprobePath?: string;
  captionCues?: Array<{ startSeconds: number; endSeconds: number; text: string }>;
  missingMediaRefs?: string[];
  skipHeavy?: boolean;
}): Promise<MediaQcSignals> {
  const binaries = getLocalRendererBinaries();
  const ffmpeg = input.ffmpegPath || binaries.ffmpeg;
  const ffprobe = input.ffprobePath || binaries.ffprobe;
  const duration = input.durationSeconds ?? null;
  const aspectRatio = parseRatio(input.width ?? null, input.height ?? null);
  const subtitleTimingIssues = evaluateSubtitleTiming({
    cues: input.captionCues || [],
    mediaDurationSeconds: duration,
  });
  const base: MediaQcSignals = {
    blackFrameRatio: null,
    frozenFrameEvents: null,
    silenceRatio: null,
    clippingSuspected: null,
    aspectRatio,
    audioPresent: Boolean(input.hasAudio),
    videoPresent: input.hasVideo !== false,
    avStartDeltaMs: null,
    subtitleTimingIssues,
    missingMediaRefs: [...(input.missingMediaRefs || [])],
    layer: "B_av_signals",
    honesty: "Automated AV quality signals only. Not a professional quality score. Human review (Layer C) required for visual/creative acceptance.",
  };
  if (input.skipHeavy) return base;

  try {
    const probe = await execFile(
      ffprobe,
      ["-v", "error", "-show_entries", "stream=codec_type,start_time", "-of", "json", input.filePath],
      { timeout: 20000, windowsHide: true },
    );
    const info = JSON.parse(probe.stdout) as {
      streams?: Array<{ codec_type?: string; start_time?: string }>;
    };
    const videoStart = Number(info.streams?.find((s) => s.codec_type === "video")?.start_time);
    const audioStart = Number(info.streams?.find((s) => s.codec_type === "audio")?.start_time);
    if (Number.isFinite(videoStart) && Number.isFinite(audioStart)) {
      base.avStartDeltaMs = Number(((audioStart - videoStart) * 1000).toFixed(1));
    }
    base.audioPresent = Boolean(info.streams?.some((s) => s.codec_type === "audio"));
    base.videoPresent = Boolean(info.streams?.some((s) => s.codec_type === "video"));
  } catch {
    // Keep defaults.
  }

  try {
    const result = await execFile(
      ffmpeg,
      [
        "-hide_banner", "-i", input.filePath,
        "-vf", "blackdetect=d=0.2:pix_th=0.10,freezedetect=n=0.003:d=0.5",
        "-af", "silencedetect=noise=-40dB:d=0.5,astats=metadata=1:reset=1",
        "-f", "null", "-",
      ],
      { timeout: 90000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
    );
    const text = `${result.stdout}\n${result.stderr}`;
    const blackStarts = (text.match(/black_start:/g) || []).length;
    const freezeStarts = (text.match(/lavfi\.freezedetect\.freeze_start/g) || []).length;
    const silenceStarts = (text.match(/silence_start:/g) || []).length;
    const peakMatches = [...text.matchAll(/Peak_level:\s*(-?[\d.]+)/g)].map((m) => Number(m[1]));
    const peak = peakMatches.length ? Math.max(...peakMatches.map((v) => Math.abs(v))) : null;
    base.frozenFrameEvents = freezeStarts;
    base.blackFrameRatio = duration && duration > 0
      ? Number(Math.min(1, blackStarts * 0.25 / duration).toFixed(4))
      : blackStarts > 0 ? 0.25 : 0;
    base.silenceRatio = duration && duration > 0
      ? Number(Math.min(1, silenceStarts * 0.5 / duration).toFixed(4))
      : silenceStarts > 0 ? 0.25 : 0;
    base.clippingSuspected = peak === null ? null : peak >= 0.99 || peak === 0;
  } catch {
    // Signals remain null when ffmpeg analysis fails.
  }

  return base;
}
