import type { VideoScene } from "@/features/video-studio/service";

export type VideoHighlightRange = {
  title: string;
  startSeconds: number;
  endSeconds: number;
  narration?: string;
};

/** Builds conventional clip-to-video scenes from manually chosen ranges on one long source clip. */
export function buildScenesFromHighlightRanges(
  sourceAssetId: string,
  ranges: VideoHighlightRange[],
  options: { transition?: "cut" | "fade"; shortClipPolicy?: VideoScene["shortClipPolicy"] } = {},
): { scenes: VideoScene[]; durationSeconds: number } {
  if (!sourceAssetId.trim()) throw new Error("Choose the long source video from this workspace library.");
  if (!ranges.length) throw new Error("Add at least one highlight range.");
  if (ranges.length > 50) throw new Error("A repurposing storyboard supports at most 50 highlight ranges.");
  const scenes = ranges.map((range, index) => {
    if (!Number.isFinite(range.startSeconds) || range.startSeconds < 0) throw new Error(`Highlight ${index + 1} start must be zero or greater.`);
    if (!Number.isFinite(range.endSeconds) || range.endSeconds <= range.startSeconds) throw new Error(`Highlight ${index + 1} end must be later than its start.`);
    const durationSeconds = Math.max(1, Math.round(range.endSeconds - range.startSeconds));
    if (durationSeconds > 1800) throw new Error(`Highlight ${index + 1} cannot exceed 30 minutes.`);
    return {
      title: (range.title.trim() || `Highlight ${index + 1}`).slice(0, 120),
      durationSeconds,
      narration: (range.narration ?? "").trim().slice(0, 3000),
      visualDirection: `Manual highlight ${index + 1} from ${range.startSeconds.toFixed(1)}s to ${range.endSeconds.toFixed(1)}s.`,
      presenterMode: "none" as const,
      assetReference: sourceAssetId,
      voiceoverAssetReference: "",
      sourceAudioEnabled: true,
      sourceAudioVolume: 0.85,
      sourceStartSeconds: Number(range.startSeconds.toFixed(3)),
      sourceEndSeconds: Number(range.endSeconds.toFixed(3)),
      shortClipPolicy: options.shortClipPolicy ?? ("error" as const),
      captionCues: [],
      transition: options.transition ?? ("cut" as const),
    };
  });
  const durationSeconds = Math.max(10, scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0));
  return { scenes, durationSeconds };
}
