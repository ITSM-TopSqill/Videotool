import type { VideoScene } from "./service";

export type ImageSequenceInput = {
  imageAssetIds: string[];
  secondsPerImage?: number;
  titlePrefix?: string;
  transition?: "cut" | "fade";
};

/**
 * Builds an ordered Image Sequence-to-Video storyboard from workspace stills.
 * Conventional FFmpeg assembly only — does not invent motion between frames.
 */
export function buildImageSequenceScenes(input: ImageSequenceInput): {
  creationMode: "image-sequence-to-video";
  scenes: VideoScene[];
  durationSeconds: number;
  script: string;
  disclaimer: string;
} {
  const imageAssetIds = [...new Set(input.imageAssetIds.filter(Boolean))];
  if (!imageAssetIds.length) throw new Error("Choose at least one image from the workspace library.");
  if (imageAssetIds.length > 40) throw new Error("An image sequence supports at most 40 images.");
  for (const id of imageAssetIds) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new Error("Image sequence items must be workspace media library IDs.");
    }
  }
  const secondsPerImage = Math.max(2, Math.min(30, Math.floor(input.secondsPerImage ?? 4)));
  const transition = input.transition === "cut" ? "cut" : "fade";
  const prefix = (input.titlePrefix || "Frame").trim().slice(0, 80) || "Frame";
  const scenes: VideoScene[] = imageAssetIds.map((assetId, index) => ({
    title: `${prefix} ${index + 1}`.slice(0, 120),
    durationSeconds: secondsPerImage,
    narration: "",
    visualDirection: `Image sequence still ${index + 1} of ${imageAssetIds.length}. Conventional assembly only — no AI motion between images.`,
    presenterMode: "none",
    assetReference: assetId,
    voiceoverAssetReference: "",
    sourceAudioEnabled: false,
    sourceAudioVolume: 0.75,
    sourceStartSeconds: 0,
    sourceEndSeconds: null,
    shortClipPolicy: "loop",
    captionCues: [],
    transition: index === 0 ? "cut" : transition,
  }));
  const disclaimer = "Image Sequence-to-Video uses uploaded stills assembled with FFmpeg. It does not generate motion between images.";
  return {
    creationMode: "image-sequence-to-video",
    scenes,
    durationSeconds: Math.max(10, scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0)),
    script: [`Image sequence (${scenes.length} frames × ${secondsPerImage}s)`, disclaimer].join("\n"),
    disclaimer,
  };
}
