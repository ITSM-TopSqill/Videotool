import type { VideoScene } from "./service";

export type ClipToVideoClipInput = {
  assetId: string;
  title?: string;
  durationSeconds?: number;
  sourceStartSeconds?: number;
  sourceEndSeconds?: number | null;
  includeSourceAudio?: boolean;
  shortClipPolicy?: "loop" | "freeze" | "error";
};

export type ClipToVideoPrepareInput = {
  clips: ClipToVideoClipInput[];
  narrationSeed?: string;
  defaultSecondsPerClip?: number;
};

const DISCLAIMER =
  "Clip-to-Video conventionally arranges uploaded clips and stills into a timed storyboard. It does not generate new AI scenes.";

/**
 * Builds a Clip-to-Video storyboard from ordered workspace clips/images.
 */
export function buildClipToVideoScenes(input: ClipToVideoPrepareInput): {
  creationMode: "clip-to-video";
  scenes: VideoScene[];
  durationSeconds: number;
  script: string;
  assemblyKind: "conventional-multi-clip";
  disclaimer: string;
  sourceAssetIds: string[];
} {
  const clips = input.clips.filter((clip) => clip.assetId);
  if (!clips.length) throw new Error("Add at least one clip or image from the workspace library.");
  if (clips.length > 40) throw new Error("Clip-to-Video supports at most 40 clips.");
  const defaultSeconds = Math.max(2, Math.min(60, Math.floor(input.defaultSecondsPerClip ?? 5)));
  const narrationSeed = (input.narrationSeed || "").trim().slice(0, 3000);
  const sourceAssetIds: string[] = [];

  const scenes: VideoScene[] = clips.map((clip, index) => {
    const assetId = clip.assetId.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(assetId)) {
      throw new Error(`Clip ${index + 1} must be a workspace media library ID.`);
    }
    sourceAssetIds.push(assetId);
    const durationSeconds = Math.max(1, Math.min(1800, Math.floor(clip.durationSeconds ?? defaultSeconds)));
    const start = Math.max(0, Number(clip.sourceStartSeconds ?? 0));
    const end = clip.sourceEndSeconds === null || clip.sourceEndSeconds === undefined
      ? null
      : Math.max(start + 0.1, Number(clip.sourceEndSeconds));
    return {
      title: (clip.title || `Clip ${index + 1}`).trim().slice(0, 120),
      durationSeconds,
      narration: narrationSeed,
      visualDirection: `Clip-to-Video scene ${index + 1} of ${clips.length}. ${DISCLAIMER}`,
      presenterMode: "none",
      assetReference: assetId,
      voiceoverAssetReference: "",
      sourceAudioEnabled: Boolean(clip.includeSourceAudio),
      sourceAudioVolume: 0.75,
      sourceStartSeconds: start,
      sourceEndSeconds: end,
      shortClipPolicy: clip.shortClipPolicy || "loop",
      captionCues: narrationSeed
        ? [{ startSeconds: 0, endSeconds: Math.min(durationSeconds, Math.max(2, Math.round(durationSeconds * 0.75))), text: narrationSeed.slice(0, 180) }]
        : [],
      transition: index === 0 ? "cut" : "fade",
    };
  });

  return {
    creationMode: "clip-to-video",
    scenes,
    durationSeconds: Math.max(10, scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0)),
    script: [`Clip-to-Video · ${scenes.length} clip(s)`, narrationSeed ? `Narration seed: ${narrationSeed}` : "", DISCLAIMER].filter(Boolean).join("\n"),
    assemblyKind: "conventional-multi-clip",
    disclaimer: DISCLAIMER,
    sourceAssetIds: [...new Set(sourceAssetIds)],
  };
}
