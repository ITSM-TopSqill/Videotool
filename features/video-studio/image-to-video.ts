import type { VideoScene } from "./service";

export type ImageToVideoMotionSettings = {
  prompt: string;
  negativePrompt?: string;
  motionDescription?: string;
  cameraMovement?: string;
  subjectPreservation?: "off" | "balanced" | "strict";
  visualConsistency?: "off" | "balanced" | "strict";
};

export type ImageToVideoPrepareInput = ImageToVideoMotionSettings & {
  imageAssetIds: string[];
  secondsPerImage?: number;
  title?: string;
  aspectRatio: string;
  exportResolution: string;
  durationSeconds?: number;
};

export type ImageToVideoAiModelCandidate = {
  id: string;
  label: string;
  license: string;
  commercialUse: "permitted-with-review" | "restricted" | "paid-api";
  typicalVramGb: string;
  typicalRamGb: string;
  inputLimits: string;
  outputs: string;
  adapterIds: string[];
  notes: string;
};

const DISCLAIMER =
  "Conventional Image-to-Video assembly uses your still images as timed scenes. It is not AI-generated motion. Pan/zoom Ken Burns effects are not used and must never be labeled as AI motion.";

const CAMERA_OPTIONS = [
  "static",
  "slow-push-in",
  "slow-pull-out",
  "pan-left",
  "pan-right",
  "orbit-subtle",
  "handheld-light",
  "crane-up",
  "custom",
] as const;

export function listImageToVideoCameraOptions() {
  return CAMERA_OPTIONS;
}

/** Self-hosted / adapter candidates for genuine I2V motion. No weights downloaded by documenting them. */
export function listImageToVideoAiModelCandidates(): ImageToVideoAiModelCandidate[] {
  return [
    {
      id: "wan-2.1-i2v",
      label: "Wan 2.1 / 2.2 Image-to-Video (open weights)",
      license: "Apache-2.0 (confirm exact checkpoint card before production)",
      commercialUse: "permitted-with-review",
      typicalVramGb: "16–40+ GB depending on variant",
      typicalRamGb: "32+ GB host recommended",
      inputLimits: "Single start image (+ optional prompt); short clips (~2–5s typical local)",
      outputs: "MP4 / frame sequences with generated motion",
      adapterIds: ["wan21-local", "fal-minimax-h3-turbo"],
      notes: "Hosted MiniMax H3 Max Turbo path via fal.ai; requires FAL_KEY and explicit VIDEO_AI_PROVIDER_APPROVED for paid generation.",
    },
    {
      id: "cogvideox-i2v",
      label: "CogVideoX Image-to-Video",
      license: "Apache-2.0 for 2B research path; larger variants need separate license review",
      commercialUse: "permitted-with-review",
      typicalVramGb: "18–24+ GB",
      typicalRamGb: "32+ GB",
      inputLimits: "Start image + text prompt",
      outputs: "Short generated motion clips",
      adapterIds: ["wan21-local"],
      notes: "Entry research candidate when GPU approved. Not installed.",
    },
    {
      id: "runway-gen4-turbo-i2v",
      label: "Runway gen4_turbo image_to_video",
      license: "Commercial API terms",
      commercialUse: "paid-api",
      typicalVramGb: "N/A (hosted)",
      typicalRamGb: "N/A",
      inputLimits: "Prompt image + prompt text; duration capped by API (~10s)",
      outputs: "Hosted MP4",
      adapterIds: ["runway-dev"],
      notes: "Optional adapter only. Never a hard dependency. Requires API key + spend approval.",
    },
    {
      id: "fal-h3-turbo-i2v",
      label: "fal.ai MiniMax H3 Max Turbo image-to-video",
      license: "Commercial fal usage + upstream model terms",
      commercialUse: "paid-api",
      typicalVramGb: "N/A (hosted)",
      typicalRamGb: "N/A",
      inputLimits: "start_image_url + prompt; short durations",
      outputs: "Hosted MP4",
      adapterIds: ["fal-minimax-h3-turbo"],
      notes: "Optional bridge adapter. Requires FAL_KEY + VIDEO_AI_PROVIDER_APPROVED.",
    },
  ];
}

export function composeImageToVideoGenerationPrompt(settings: ImageToVideoMotionSettings): string {
  const prompt = settings.prompt.trim();
  if (!prompt || prompt.length > 3500) throw new Error("Image-to-Video prompt must be between 1 and 3500 characters.");
  const negative = (settings.negativePrompt || "").trim().slice(0, 1000);
  const motion = (settings.motionDescription || "").trim().slice(0, 1000);
  const camera = (settings.cameraMovement || "static").trim().slice(0, 80);
  if (!CAMERA_OPTIONS.includes(camera as (typeof CAMERA_OPTIONS)[number]) && camera !== "custom") {
    // allow free-text custom camera strings up to 80 chars
  }
  const subject = settings.subjectPreservation || "balanced";
  const consistency = settings.visualConsistency || "balanced";
  const header = [
    "[[uas-i2v-options]]",
    `negativePrompt=${JSON.stringify(negative)}`,
    `motionDescription=${JSON.stringify(motion)}`,
    `cameraMovement=${JSON.stringify(camera)}`,
    `subjectPreservation=${JSON.stringify(subject)}`,
    `visualConsistency=${JSON.stringify(consistency)}`,
    "[[/uas-i2v-options]]",
  ].join("\n");
  return `${header}\n${prompt}`.slice(0, 4000);
}

export function parseImageToVideoGenerationPrompt(raw: string): ImageToVideoMotionSettings {
  const text = raw.trim();
  const match = text.match(/\[\[uas-i2v-options\]\]([\s\S]*?)\[\[\/uas-i2v-options\]\]/);
  if (!match) {
    return { prompt: text.slice(0, 3500) };
  }
  const block = match[1] || "";
  const read = (key: string) => {
    const line = block.split(/\r?\n/).find((entry) => entry.startsWith(`${key}=`));
    if (!line) return "";
    try {
      return JSON.parse(line.slice(key.length + 1)) as string;
    } catch {
      return line.slice(key.length + 1);
    }
  };
  const prompt = text.slice(match.index! + match[0].length).trim();
  const subjectRaw = read("subjectPreservation");
  const consistencyRaw = read("visualConsistency");
  return {
    prompt: (prompt || "Image to video").slice(0, 3500),
    negativePrompt: read("negativePrompt").slice(0, 1000),
    motionDescription: read("motionDescription").slice(0, 1000),
    cameraMovement: read("cameraMovement").slice(0, 80) || "static",
    subjectPreservation: subjectRaw === "off" || subjectRaw === "strict" ? subjectRaw : "balanced",
    visualConsistency: consistencyRaw === "off" || consistencyRaw === "strict" ? consistencyRaw : "balanced",
  };
}

/**
 * Builds a conventional Image-to-Video storyboard from workspace stills.
 * Does not invent motion, does not apply Ken Burns, and does not claim AI generation.
 */
export function buildImageToVideoScenes(input: ImageToVideoPrepareInput): {
  creationMode: "image-to-video";
  scenes: VideoScene[];
  durationSeconds: number;
  script: string;
  assemblyKind: "conventional-still-images";
  disclaimer: string;
  generationPrompt: string;
  sourceAssetIds: string[];
} {
  const imageAssetIds = [...new Set(input.imageAssetIds.filter(Boolean))];
  if (!imageAssetIds.length) throw new Error("Choose at least one image from the workspace library for Image-to-Video.");
  if (imageAssetIds.length > 8) throw new Error("Image-to-Video supports at most 8 reference/source images in one preparation.");
  for (const id of imageAssetIds) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new Error("Image-to-Video sources must be workspace media library IDs.");
    }
  }
  const prompt = input.prompt.trim();
  if (!prompt || prompt.length > 3500) throw new Error("Add an Image-to-Video prompt between 1 and 3500 characters.");

  const secondsPerImage = Math.max(2, Math.min(30, Math.floor(input.secondsPerImage ?? Math.max(3, Math.floor((input.durationSeconds || 12) / imageAssetIds.length)))));
  const motion = (input.motionDescription || "").trim();
  const camera = (input.cameraMovement || "static").trim() || "static";
  const titleBase = (input.title || "Image scene").trim().slice(0, 80) || "Image scene";

  const scenes: VideoScene[] = imageAssetIds.map((assetId, index) => {
    const title = imageAssetIds.length === 1 ? titleBase.slice(0, 120) : `${titleBase} ${index + 1}`.slice(0, 120);
    const narration = [prompt, motion].filter(Boolean).join(" — ").slice(0, 3000);
    return {
      title,
      durationSeconds: secondsPerImage,
      narration,
      visualDirection: [
        `Source still ${index + 1} of ${imageAssetIds.length}.`,
        `Requested camera (AI motion pending): ${camera}.`,
        motion ? `Requested motion (AI motion pending): ${motion}` : "",
        `Subject preservation: ${input.subjectPreservation || "balanced"}; visual consistency: ${input.visualConsistency || "balanced"}.`,
        DISCLAIMER,
      ].filter(Boolean).join(" "),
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

  const generationPrompt = composeImageToVideoGenerationPrompt(input);
  const script = [
    `Image-to-Video · ${imageAssetIds.length} source image(s)`,
    `Aspect ${input.aspectRatio} · ${input.exportResolution}`,
    `Prompt: ${prompt}`,
    input.negativePrompt?.trim() ? `Negative: ${input.negativePrompt.trim()}` : "",
    motion ? `Motion request: ${motion}` : "",
    `Camera request: ${camera}`,
    DISCLAIMER,
  ].filter(Boolean).join("\n");

  return {
    creationMode: "image-to-video",
    scenes,
    durationSeconds: Math.max(10, scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0)),
    script,
    assemblyKind: "conventional-still-images",
    disclaimer: DISCLAIMER,
    generationPrompt,
    sourceAssetIds: imageAssetIds,
  };
}
