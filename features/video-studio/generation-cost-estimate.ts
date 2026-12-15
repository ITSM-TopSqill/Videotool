/** Indicative Pruna list prices; this estimate never submits a generation request. */
export const PRUNA_COST_REFERENCE = {
  usdToInr: 92,
  imageUsdPerOutput: 0.005,
  video480pCostUsdPerSecond: 0.01,
  video4kCostUsdPerSecond: 0.105,
  video4kSpeedUsdPerSecond: 0.115,
  video4kQualityUsdPerSecond: 0.155,
  video4kNativeUsdPerSecond: 0.42,
  source: "https://docs.api.pruna.ai/guides/models/p-video-2-pro",
} as const;

export function estimatePrunaStoryboardCost(input: {
  shotCount: number;
  videoSeconds: number;
  usdToInr?: number;
}) {
  const shotCount = Math.max(0, Math.floor(input.shotCount));
  const videoSeconds = Math.max(0, input.videoSeconds);
  const exchangeRate = input.usdToInr ?? PRUNA_COST_REFERENCE.usdToInr;
  const imageUsd = shotCount * PRUNA_COST_REFERENCE.imageUsdPerOutput;
  const draftVideoUsd = videoSeconds * PRUNA_COST_REFERENCE.video480pCostUsdPerSecond;
  const standardVideoUsd = videoSeconds * PRUNA_COST_REFERENCE.video4kCostUsdPerSecond;
  return {
    storyboardImagesInr: imageUsd * exchangeRate,
    draftTotalInr: (imageUsd + draftVideoUsd) * exchangeRate,
    standardTotalInr: (imageUsd + standardVideoUsd) * exchangeRate,
    native4kTotalInr: (imageUsd + videoSeconds * PRUNA_COST_REFERENCE.video4kNativeUsdPerSecond) * exchangeRate,
    shotCount,
    videoSeconds,
    exchangeRate,
    includesRetries: false,
  };
}
