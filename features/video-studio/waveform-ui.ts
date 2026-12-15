/** Client-safe waveform display/scrub helpers (no FFmpeg). */

export type WaveformPeaks = {
  assetId: string | null;
  sampleRate: number;
  channels: 1;
  durationSeconds: number;
  /** Peak magnitudes 0–1, one per bucket. */
  peaks: number[];
  bucketDurationSeconds: number;
  source: "ffmpeg-pcm" | "fixture-synthetic";
  honesty: string;
};

export function syntheticWaveformPeaks(input: {
  durationSeconds: number;
  buckets?: number;
  assetId?: string | null;
  seed?: number;
}): WaveformPeaks {
  const durationSeconds = Math.max(0.1, Math.min(1800, input.durationSeconds));
  const buckets = Math.max(8, Math.min(512, input.buckets || Math.ceil(durationSeconds * 20)));
  const seed = input.seed ?? 1;
  const peaks = Array.from({ length: buckets }, (_, index) => {
    const t = index / buckets;
    const wave = Math.abs(Math.sin((t * 11 + seed) * Math.PI) * 0.55 + Math.sin((t * 29 + seed) * 2) * 0.35);
    return Number(Math.min(1, Math.max(0.02, wave)).toFixed(4));
  });
  return {
    assetId: input.assetId ?? null,
    sampleRate: 8000,
    channels: 1,
    durationSeconds,
    peaks,
    bucketDurationSeconds: durationSeconds / buckets,
    source: "fixture-synthetic",
    honesty: "Synthetic waveform for UI/tests — not measured from media. Do not treat as QC evidence.",
  };
}

/** Map a timeline click (0–1 across waveform width) to media seconds. */
export function scrubWaveformToSeconds(peaks: WaveformPeaks, ratio: number): number {
  const clean = Math.min(1, Math.max(0, ratio));
  return Number((clean * peaks.durationSeconds).toFixed(3));
}

/** Peak index nearest to a media time (for playhead highlight). */
export function peakIndexAtSeconds(peaks: WaveformPeaks, seconds: number): number {
  if (!peaks.peaks.length) return 0;
  const index = Math.floor(seconds / Math.max(0.001, peaks.bucketDurationSeconds));
  return Math.min(peaks.peaks.length - 1, Math.max(0, index));
}

/** SVG path for a peak strip (unit height). */
export function waveformSvgPath(peaks: number[], width: number, height: number): string {
  if (!peaks.length) return "";
  const mid = height / 2;
  const step = width / peaks.length;
  const top = peaks.map((peak, index) => {
    const x = index * step;
    const y = mid - peak * mid;
    return `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");
  const bottom = [...peaks].reverse().map((peak, revIndex) => {
    const index = peaks.length - 1 - revIndex;
    const x = index * step;
    const y = mid + peak * mid;
    return `L${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(" ");
  return `${top} ${bottom} Z`;
}
