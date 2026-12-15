import type { VideoScene } from "./service";

export type VideoToVideoPrepareInput = {
  sourceVideoAssetId: string;
  prompt?: string;
  styleNotes?: string;
  startSeconds?: number;
  endSeconds?: number | null;
  durationSeconds?: number;
  title?: string;
  shortClipPolicy?: "loop" | "freeze" | "error";
  includeSourceAudio?: boolean;
};

const DISCLAIMER =
  "Conventional Video-to-Video reframes, captions, and re-encodes a supplied clip. It is not AI restyling or generative transformation. Genuine V2V transformation remains an open AI requirement.";

export type VideoToVideoAiSettings = {
  prompt: string;
  negativePrompt?: string;
  transformStrength?: "subtle" | "balanced" | "strong";
  preserveStructure?: boolean;
};

export function composeVideoToVideoGenerationPrompt(settings: VideoToVideoAiSettings): string {
  const prompt = settings.prompt.trim();
  if (!prompt || prompt.length > 3500) throw new Error("AI Video-to-Video prompt must be between 1 and 3500 characters.");
  return [
    "[[uas-v2v-options]]",
    `negativePrompt=${JSON.stringify((settings.negativePrompt || "").trim().slice(0, 1000))}`,
    `transformStrength=${JSON.stringify(settings.transformStrength || "balanced")}`,
    `preserveStructure=${JSON.stringify(Boolean(settings.preserveStructure ?? true))}`,
    "[[/uas-v2v-options]]",
    prompt,
  ].join("\n").slice(0, 4000);
}

export function parseVideoToVideoGenerationPrompt(raw: string): VideoToVideoAiSettings {
  const text = raw.trim();
  const match = text.match(/\[\[uas-v2v-options\]\]([\s\S]*?)\[\[\/uas-v2v-options\]\]/);
  if (!match) return { prompt: text.slice(0, 3500) };
  const block = match[1] || "";
  const read = (key: string) => {
    const line = block.split(/\r?\n/).find((entry) => entry.startsWith(`${key}=`));
    if (!line) return "";
    try { return JSON.parse(line.slice(key.length + 1)) as string; } catch { return line.slice(key.length + 1); }
  };
  const strength = read("transformStrength");
  return {
    prompt: text.slice(match.index! + match[0].length).trim().slice(0, 3500) || "Video transform",
    negativePrompt: read("negativePrompt").slice(0, 1000),
    transformStrength: strength === "subtle" || strength === "strong" ? strength : "balanced",
    preserveStructure: read("preserveStructure") !== "false",
  };
}

/**
 * Builds a conventional Video-to-Video / enhancement-ready storyboard from one workspace clip.
 * AI restyle remains a separate generation-job path.
 */
export function buildVideoToVideoScenes(input: VideoToVideoPrepareInput): {
  creationMode: "video-to-video";
  scenes: VideoScene[];
  durationSeconds: number;
  script: string;
  assemblyKind: "conventional-clip-reframe";
  disclaimer: string;
  sourceAssetIds: string[];
} {
  const sourceVideoAssetId = input.sourceVideoAssetId.trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sourceVideoAssetId)) {
    throw new Error("Choose a workspace video clip for Video-to-Video.");
  }
  const startSeconds = Math.max(0, Number(input.startSeconds ?? 0));
  const endSeconds = input.endSeconds === null || input.endSeconds === undefined
    ? null
    : Math.max(startSeconds + 0.1, Number(input.endSeconds));
  const durationSeconds = Math.max(2, Math.min(1800, Math.floor(input.durationSeconds ?? (endSeconds !== null ? endSeconds - startSeconds : 10))));
  const prompt = (input.prompt || "").trim().slice(0, 3500);
  const styleNotes = (input.styleNotes || "").trim().slice(0, 1500);
  const title = (input.title || "Transformed clip").trim().slice(0, 120) || "Transformed clip";
  const narration = [prompt, styleNotes].filter(Boolean).join(" — ").slice(0, 3000);

  const scene: VideoScene = {
    title,
    durationSeconds,
    narration,
    visualDirection: [
      "Conventional reframe / caption / brand path from uploaded clip.",
      prompt ? `Requested AI restyle (pending approved provider): ${prompt}` : "No AI restyle prompt recorded.",
      styleNotes ? `Style notes: ${styleNotes}` : "",
      DISCLAIMER,
    ].filter(Boolean).join(" "),
    presenterMode: "none",
    assetReference: sourceVideoAssetId,
    voiceoverAssetReference: "",
    sourceAudioEnabled: Boolean(input.includeSourceAudio),
    sourceAudioVolume: 0.75,
    sourceStartSeconds: startSeconds,
    sourceEndSeconds: endSeconds,
    shortClipPolicy: input.shortClipPolicy || "loop",
    captionCues: narration
      ? [{ startSeconds: 0, endSeconds: Math.min(durationSeconds, Math.max(2, Math.round(durationSeconds * 0.8))), text: narration.slice(0, 180) }]
      : [],
    transition: "cut",
  };

  return {
    creationMode: "video-to-video",
    scenes: [scene],
    durationSeconds: Math.max(10, durationSeconds),
    script: [`Video-to-Video conventional clip`, prompt ? `Prompt: ${prompt}` : "", styleNotes ? `Style: ${styleNotes}` : "", DISCLAIMER].filter(Boolean).join("\n"),
    assemblyKind: "conventional-clip-reframe",
    disclaimer: DISCLAIMER,
    sourceAssetIds: [sourceVideoAssetId],
  };
}
