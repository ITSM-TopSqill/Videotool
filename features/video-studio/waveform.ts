/**
 * Audio waveform peak generation for timeline visualization + scrubbing.
 * Uses FFmpeg pcm extract when available; fixture peaks are labeled honestly.
 */

import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { getLocalRendererBinaries } from "@/features/ai-video/local-renderer";
import {
  syntheticWaveformPeaks,
  type WaveformPeaks,
} from "./waveform-ui";

export {
  peakIndexAtSeconds,
  scrubWaveformToSeconds,
  syntheticWaveformPeaks,
  waveformSvgPath,
  type WaveformPeaks,
} from "./waveform-ui";

const execFile = promisify(execFileCallback);

/**
 * Extract mono PCM via ffmpeg and compute peak buckets.
 * Returns fixture synthetic peaks if ffmpeg fails (labeled).
 */
export async function generateWaveformPeaks(input: {
  filePath: string;
  assetId?: string | null;
  buckets?: number;
  maxDurationSeconds?: number;
  ffmpegPath?: string;
}): Promise<WaveformPeaks> {
  const binaries = getLocalRendererBinaries();
  const ffmpeg = input.ffmpegPath || binaries.ffmpeg;
  const buckets = Math.max(8, Math.min(512, input.buckets || 120));
  const maxDuration = Math.max(1, Math.min(1800, input.maxDurationSeconds || 120));
  const dir = await mkdtemp(path.join(os.tmpdir(), "uas-wave-"));
  const pcmPath = path.join(dir, "mono.s16le");
  try {
    await execFile(ffmpeg, [
      "-hide_banner", "-y",
      "-i", input.filePath,
      "-t", String(maxDuration),
      "-ac", "1",
      "-ar", "8000",
      "-f", "s16le",
      pcmPath,
    ], { timeout: 60000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
    const bytes = await readFile(pcmPath);
    const sampleCount = Math.floor(bytes.length / 2);
    if (sampleCount < 8) {
      return syntheticWaveformPeaks({ durationSeconds: 1, buckets, assetId: input.assetId });
    }
    const durationSeconds = sampleCount / 8000;
    const samplesPerBucket = Math.max(1, Math.floor(sampleCount / buckets));
    const peaks: number[] = [];
    for (let bucket = 0; bucket < buckets; bucket += 1) {
      const start = bucket * samplesPerBucket;
      const end = Math.min(sampleCount, start + samplesPerBucket);
      let peak = 0;
      for (let index = start; index < end; index += 1) {
        const sample = bytes.readInt16LE(index * 2) / 32768;
        const magnitude = Math.abs(sample);
        if (magnitude > peak) peak = magnitude;
      }
      peaks.push(Number(Math.min(1, peak).toFixed(4)));
    }
    return {
      assetId: input.assetId ?? null,
      sampleRate: 8000,
      channels: 1,
      durationSeconds: Number(durationSeconds.toFixed(3)),
      peaks,
      bucketDurationSeconds: durationSeconds / buckets,
      source: "ffmpeg-pcm",
      honesty: "Peaks measured from decoded mono PCM via local FFmpeg — visualization aid, not a QC scorecard.",
    };
  } catch {
    return syntheticWaveformPeaks({
      durationSeconds: Math.min(maxDuration, 30),
      buckets,
      assetId: input.assetId,
    });
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function writeWaveformCacheJson(filePath: string, peaks: WaveformPeaks) {
  await writeFile(filePath, JSON.stringify(peaks), "utf8");
}
