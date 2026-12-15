export type VideoDeliveryPreset = {
  id: string;
  label: string;
  platform: string;
  aspectRatio: "9:16" | "16:9" | "1:1" | "4:5" | "3:2";
  exportResolution: "HD" | "FULL_HD";
  suggestedDurationSeconds: number;
  notes: string;
};

/** Conventional delivery targets — not AI generation and not platform API publishing. */
export const VIDEO_DELIVERY_PRESETS: VideoDeliveryPreset[] = [
  {
    id: "ig-reels",
    label: "Instagram Reels / TikTok portrait",
    platform: "Short-form social",
    aspectRatio: "9:16",
    exportResolution: "FULL_HD",
    suggestedDurationSeconds: 30,
    notes: "Portrait H.264 export target. Publishing connectors are separate.",
  },
  {
    id: "yt-shorts",
    label: "YouTube Shorts",
    platform: "YouTube",
    aspectRatio: "9:16",
    exportResolution: "FULL_HD",
    suggestedDurationSeconds: 45,
    notes: "Portrait short-form target. Caption files can be downloaded as SRT/VTT.",
  },
  {
    id: "yt-landscape",
    label: "YouTube landscape",
    platform: "YouTube",
    aspectRatio: "16:9",
    exportResolution: "FULL_HD",
    suggestedDurationSeconds: 120,
    notes: "Landscape Full HD assembly. Long exports remain capability-gated on this host.",
  },
  {
    id: "linkedin-square",
    label: "LinkedIn square",
    platform: "LinkedIn",
    aspectRatio: "1:1",
    exportResolution: "HD",
    suggestedDurationSeconds: 30,
    notes: "Square social cut. Brand kit and captions remain conventional overlays.",
  },
  {
    id: "feed-4x5",
    label: "Feed 4:5",
    platform: "Social feed",
    aspectRatio: "4:5",
    exportResolution: "HD",
    suggestedDurationSeconds: 20,
    notes: "Vertical feed crop target using conventional scale/crop.",
  },
];

export function getVideoDeliveryPreset(id: string) {
  return VIDEO_DELIVERY_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function applyVideoDeliveryPreset<T extends { aspectRatio: string; exportResolution: string; durationSeconds: number }>(
  project: T,
  presetId: string,
): T & { aspectRatio: string; exportResolution: string; durationSeconds: number } {
  const preset = getVideoDeliveryPreset(presetId);
  if (!preset) throw new Error("Choose a supported delivery preset.");
  return {
    ...project,
    aspectRatio: preset.aspectRatio,
    exportResolution: preset.exportResolution,
    durationSeconds: Math.max(10, Math.min(1800, preset.suggestedDurationSeconds)),
  };
}
