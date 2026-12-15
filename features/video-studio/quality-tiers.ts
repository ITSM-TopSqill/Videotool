/** Client-safe quality preference labels (no Node / provider imports). */

import type { QualityPreferenceId } from "./media-roles";

export type QualityTier = {
  id: QualityPreferenceId;
  label: string;
  width: number;
  height: number;
  /** For 9:16 the width/height swap in applyAspect. */
  exportResolution: "HD" | "FULL_HD" | "4K";
};

export const QUALITY_TIERS: QualityTier[] = [
  { id: "HD", label: "HD 1280×720", width: 1280, height: 720, exportResolution: "HD" },
  { id: "FULL_HD", label: "Full HD 1920×1080", width: 1920, height: 1080, exportResolution: "FULL_HD" },
  { id: "UHD_4K", label: "4K UHD 3840×2160", width: 3840, height: 2160, exportResolution: "4K" },
  { id: "BEST_AVAILABLE", label: "Best available verified quality", width: 1920, height: 1080, exportResolution: "FULL_HD" },
];
