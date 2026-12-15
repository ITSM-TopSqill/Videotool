import type { VideoScene } from "./service";

export type ProductImageMarketingInput = {
  productName: string;
  valueProposition: string;
  callToAction: string;
  imageAssetIds: string[];
  secondsPerImage?: number;
};

/**
 * Builds a conventional still-scene storyboard from product photos.
 * Does not animate or invent product visuals — FFmpeg assembly only.
 */
export function buildProductImageMarketingScenes(input: ProductImageMarketingInput): {
  creationMode: "product-image-marketing-video";
  scenes: VideoScene[];
  durationSeconds: number;
  script: string;
} {
  const productName = input.productName.trim();
  const valueProposition = input.valueProposition.trim();
  const callToAction = input.callToAction.trim();
  if (!productName || productName.length > 120) throw new Error("Product name must be between 1 and 120 characters.");
  if (valueProposition.length > 1500) throw new Error("Value proposition cannot exceed 1500 characters.");
  if (callToAction.length > 240) throw new Error("Call to action cannot exceed 240 characters.");
  const imageAssetIds = [...new Set(input.imageAssetIds.filter(Boolean))];
  if (!imageAssetIds.length) throw new Error("Choose at least one product image from the workspace library.");
  if (imageAssetIds.length > 20) throw new Error("A product marketing storyboard supports at most 20 images.");
  for (const id of imageAssetIds) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new Error("Product images must be workspace media library IDs.");
    }
  }
  const secondsPerImage = Math.max(2, Math.min(30, Math.floor(input.secondsPerImage ?? 5)));
  const scenes: VideoScene[] = imageAssetIds.map((assetId, index) => {
    const isLast = index === imageAssetIds.length - 1;
    const title = index === 0
      ? productName.slice(0, 120)
      : isLast && callToAction
        ? callToAction.slice(0, 120)
        : `${productName.slice(0, 80)} · ${index + 1}`.slice(0, 120);
    const narration = index === 0
      ? [productName, valueProposition].filter(Boolean).join(". ").slice(0, 3000)
      : isLast
        ? [callToAction || valueProposition, productName].filter(Boolean).join(". ").slice(0, 3000)
        : valueProposition.slice(0, 3000);
    return {
      title,
      durationSeconds: secondsPerImage,
      narration,
      visualDirection: `Product still ${index + 1} of ${imageAssetIds.length}. Conventional assembly only — no AI product animation.`,
      presenterMode: "none",
      assetReference: assetId,
      voiceoverAssetReference: "",
      sourceAudioEnabled: false,
      sourceAudioVolume: 0.75,
      sourceStartSeconds: 0,
      sourceEndSeconds: null,
      shortClipPolicy: "loop",
      captionCues: narration
        ? [{ startSeconds: 0, endSeconds: Math.min(secondsPerImage, Math.max(2, Math.round(secondsPerImage * 0.8))), text: narration.slice(0, 180) }]
        : [],
      transition: index === 0 ? "cut" : "fade",
    };
  });
  const script = [
    `Product: ${productName}`,
    valueProposition ? `Value: ${valueProposition}` : "",
    callToAction ? `CTA: ${callToAction}` : "",
    "Assembly: conventional still scenes from uploaded product photos (not AI motion).",
  ].filter(Boolean).join("\n");
  return {
    creationMode: "product-image-marketing-video",
    scenes,
    durationSeconds: Math.max(10, scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0)),
    script,
  };
}
