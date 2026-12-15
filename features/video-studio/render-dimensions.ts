/** Client-safe export dimension math (no FFmpeg / filesystem). */

const ratioValues: Record<string, [number, number]> = {
  "9:16": [9, 16],
  "16:9": [16, 9],
  "1:1": [1, 1],
  "4:5": [4, 5],
  "3:2": [3, 2],
};

const resolutionLongEdge = {
  HD: 1280,
  FULL_HD: 1920,
  "4K": 3840,
} as const;

export function getRenderDimensions(aspectRatio: string, resolution: string): { width: number; height: number } {
  const ratio = ratioValues[aspectRatio];
  const longEdge = resolutionLongEdge[resolution as keyof typeof resolutionLongEdge];
  if (!ratio || !longEdge) throw new Error("The selected aspect ratio or render resolution is not supported by the local renderer.");
  const isPortrait = ratio[0] < ratio[1];
  const long = Math.floor(longEdge / 2) * 2;
  const short = Math.floor((long * Math.min(...ratio) / Math.max(...ratio)) / 2) * 2;
  return isPortrait ? { width: short, height: long } : { width: long, height: short };
}

export function validateExportDimensions(actual: { width: number; height: number }, expected: { width: number; height: number }) {
  return actual.width === expected.width && actual.height === expected.height;
}
