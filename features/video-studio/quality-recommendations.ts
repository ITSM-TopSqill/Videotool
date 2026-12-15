import { discoverVideoGenerationProvider, resolveConfiguredVideoGenerationStatus } from "@/features/ai-video/provider-registry";
import type { QualityPreferenceId } from "./media-roles";
import { QUALITY_TIERS, type QualityTier } from "./quality-tiers";

export { QUALITY_TIERS, type QualityTier } from "./quality-tiers";

export type QualityRecommendation = {
  preference: QualityPreferenceId;
  exportResolution: "HD" | "FULL_HD" | "4K";
  aspectRatio: string;
  exportPixelSize: { width: number; height: number };
  /** Layer 1 — what the generative model actually produces when known. */
  nativeGeneration: {
    known: boolean;
    width: number | null;
    height: number | null;
    note: string;
  };
  /** Layer 2 — working encode size before optional upscale (often matches native or HD). */
  intermediateProcessing: {
    width: number;
    height: number;
    note: string;
  };
  /** Layer 3 — conventional or future AI upscale to approach export size. */
  upscale: {
    required: boolean;
    note: string;
  };
  /** Layer 4 — final delivered file dimensions. */
  finalExport: {
    width: number;
    height: number;
    note: string;
  };
  disclosure: string[];
  engineSupportsExportTarget: boolean;
  recommendedLabel: string;
};

export function dimensionsForAspect(width: number, height: number, aspectRatio: string) {
  if (aspectRatio === "9:16") return { width: height, height: width };
  if (aspectRatio === "1:1") {
    const edge = Math.min(width, height);
    return { width: edge, height: edge };
  }
  if (aspectRatio === "4:5") {
    const w = Math.min(width, Math.round(height * 4 / 5));
    return { width: w, height: Math.round(w * 5 / 4) };
  }
  if (aspectRatio === "3:2") {
    const w = Math.min(width, Math.round(height * 3 / 2));
    return { width: w, height: Math.round(w * 2 / 3) };
  }
  return { width, height };
}

/**
 * Recommend export quality while disclosing native AI resolution vs upscale vs final export.
 * Uses owned Wan A40 pilot evidence (704×1280) as the known native reference when owned engine is selected.
 */
export function recommendProductionQuality(input: {
  preference?: QualityPreferenceId | null;
  aspectRatio?: string;
  environment?: NodeJS.ProcessEnv | Record<string, string | undefined>;
}): QualityRecommendation {
  const aspectRatio = input.aspectRatio || "16:9";
  const preference = input.preference || "BEST_AVAILABLE";
  const tier = QUALITY_TIERS.find((item) => item.id === preference) || QUALITY_TIERS[3];
  const provider = discoverVideoGenerationProvider(input.environment);
  const status = resolveConfiguredVideoGenerationStatus(input.environment);

  const ownedNative = provider?.id === "owned-wan-worker"
    ? { width: aspectRatio === "9:16" || aspectRatio === "4:5" ? 704 : 1280, height: aspectRatio === "9:16" || aspectRatio === "4:5" ? 1280 : 704 }
    : null;

  let exportResolution = tier.exportResolution;
  if (preference === "BEST_AVAILABLE") {
    if (provider?.capabilities.resolutions.includes("FULL_HD")) exportResolution = "FULL_HD";
    else if (provider?.capabilities.resolutions.includes("HD")) exportResolution = "HD";
    else exportResolution = "FULL_HD";
  }

  const base = QUALITY_TIERS.find((item) => item.exportResolution === exportResolution) || tier;
  const exportPixelSize = dimensionsForAspect(base.width, base.height, aspectRatio);
  const engineSupportsExportTarget = Boolean(
    !provider || provider.capabilities.resolutions.includes(exportResolution),
  );

  const nativeKnown = Boolean(ownedNative);
  const upscaleRequired = nativeKnown
    ? (ownedNative!.width * ownedNative!.height) < (exportPixelSize.width * exportPixelSize.height)
    : exportResolution === "4K";

  const intermediate = nativeKnown
    ? dimensionsForAspect(ownedNative!.width, ownedNative!.height, aspectRatio)
    : dimensionsForAspect(1280, 720, aspectRatio);

  const disclosure = [
    `1) Native AI generation: ${nativeKnown ? `${ownedNative!.width}×${ownedNative!.height} (A40 Wan reference)` : "unknown — do not claim native 4K"}.`,
    `2) Intermediate processing: ${intermediate.width}×${intermediate.height} (working encode / assembly size).`,
    `3) Upscale: ${upscaleRequired ? "required for export target (conventional unless an approved AI upscaler exists)" : "not required vs known native reference"}.`,
    `4) Final export: ${exportPixelSize.width}×${exportPixelSize.height} (${exportResolution}) at ${aspectRatio}.`,
    status.configured
      ? `Engine status: ${status.message}`
      : "Generative engine not live-approved; export dimensions still apply to conventional FFmpeg assembly.",
  ];

  return {
    preference,
    exportResolution,
    aspectRatio,
    exportPixelSize,
    nativeGeneration: {
      known: nativeKnown,
      width: ownedNative?.width ?? null,
      height: ownedNative?.height ?? null,
      note: nativeKnown
        ? "Native size from preserved A40 Wan pilot reference — not a promise for every future run."
        : "Native size unverified for the current engine.",
    },
    intermediateProcessing: {
      width: intermediate.width,
      height: intermediate.height,
      note: "Working size used before optional upscale or final export remap.",
    },
    upscale: {
      required: upscaleRequired,
      note: upscaleRequired
        ? "Upscale/export scaling is conventional post-process unless a verified AI upscaler is approved."
        : "No upscale required relative to known native reference.",
    },
    finalExport: {
      width: exportPixelSize.width,
      height: exportPixelSize.height,
      note: "Delivered file dimensions after conventional assembly/export.",
    },
    disclosure,
    engineSupportsExportTarget,
    recommendedLabel: `${base.label} export · ${aspectRatio}`,
  };
}

export { validateExportDimensions } from "./render-dimensions";
