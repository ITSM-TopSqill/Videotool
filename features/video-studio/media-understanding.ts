import type { MediaAssetRole, MediaUnderstandingReport, SelectedMediaItem } from "./media-roles";

export type LibraryAssetFixture = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  description?: string;
  tags?: string[];
};

/**
 * Honest media understanding: metadata + filename/tag heuristics + manual overrides.
 * Does NOT call vision models or paid APIs. automatedVisionAvailable is always false until a verified analyzer exists.
 */
export function analyzeSelectedMedia(input: {
  selected: SelectedMediaItem[];
  assets: LibraryAssetFixture[];
}): MediaUnderstandingReport {
  const byId = new Map(input.assets.map((asset) => [asset.id, asset]));
  const items = input.selected.map((selection) => {
    const asset = byId.get(selection.assetId);
    if (!asset) {
      throw new Error(`Selected asset ${selection.assetId} is not available in this workspace library.`);
    }
    const kind = asset.mimeType.startsWith("image/")
      ? "image" as const
      : asset.mimeType.startsWith("video/")
        ? "video" as const
        : asset.mimeType.startsWith("audio/")
          ? "audio" as const
          : asset.mimeType.includes("presentation") || asset.mimeType.includes("word")
            ? "document" as const
            : "other" as const;

    const tokens = tokenize(`${asset.originalName} ${asset.description || ""} ${(asset.tags || []).join(" ")} ${selection.manualDescription || ""}`);
    const subjects = unique([
      ...guessSubjects(tokens, selection.role),
      ...(selection.manualDescription ? [selection.manualDescription.slice(0, 120)] : []),
    ]).slice(0, 6);

    return {
      assetId: asset.id,
      role: selection.role,
      mimeType: asset.mimeType,
      originalName: asset.originalName,
      kind,
      mainSubjects: subjects.length ? subjects : [kind === "audio" ? "Speech or music bed (manual confirm)" : "Subject not identified — add a manual description"],
      objectsAndProducts: unique(tokens.filter((token) => /product|pack|bottle|phone|laptop|logo|box|ui|screen/i.test(token))).slice(0, 6),
      environment: guessEnvironment(tokens),
      visualStyle: guessStyle(tokens, selection.role),
      composition: kind === "image" || kind === "video"
        ? "Composition not measured by a vision model — describe framing manually if needed."
        : "n/a",
      imageQualityNotes: kind === "image"
        ? `Library file ${Math.round(asset.sizeBytes / 1024)} KB; pixel quality not probed without an approved analyzer.`
        : kind === "video"
          ? "Video quality/duration require ffprobe or an approved analyzer; treat as unknown unless measured."
          : "n/a",
      videoDurationSeconds: null,
      sceneChangeNotes: kind === "video"
        ? "Automatic scene-change detection is not available without an approved analyzer."
        : "",
      audioSpeechNotes: kind === "audio"
        ? "ASR/speech diarization gated — describe speakers manually or wait for ASR_PROVIDER_APPROVED."
        : kind === "video"
          ? "Embedded audio not transcribed without approved ASR."
          : "",
      manualDescription: selection.manualDescription || asset.description || "",
      source: selection.manualDescription ? "manual" as const : "metadata-heuristic" as const,
    };
  });

  return {
    analyzedAt: new Date().toISOString(),
    automatedVisionAvailable: false,
    honesty: "No automated vision/video understanding model is approved or verified in this workspace. Results are metadata heuristics plus your manual descriptions only.",
    items,
  };
}

function tokenize(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]+/gi, " ")
    .split(/\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 2);
}

function unique(values: string[]) {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function guessSubjects(tokens: string[], role: MediaAssetRole) {
  if (role === "logo") return ["Brand logo"];
  if (role === "product-photo") return ["Product"];
  if (role === "character-reference") return ["Character / talent reference"];
  if (role === "voice-audio") return ["Narration / dialogue audio"];
  if (role === "music-audio") return ["Music bed"];
  return tokens.filter((token) => !/img|image|video|audio|file|final|export|copy|draft/i.test(token)).slice(0, 4);
}

function guessEnvironment(tokens: string[]) {
  if (tokens.some((token) => /studio|backdrop/i.test(token))) return "Studio / controlled backdrop (heuristic)";
  if (tokens.some((token) => /outdoor|street|city|nature|beach/i.test(token))) return "Outdoor / location (heuristic)";
  if (tokens.some((token) => /office|desk|screen|ui|app/i.test(token))) return "Indoor / product UI (heuristic)";
  return "Environment unknown — describe manually";
}

function guessStyle(tokens: string[], role: MediaAssetRole) {
  if (role === "logo") return "Brand identity mark";
  if (tokens.some((token) => /cinematic|film/i.test(token))) return "Cinematic (heuristic)";
  if (tokens.some((token) => /cartoon|anime|illustr/i.test(token))) return "Illustrated / animated (heuristic)";
  if (tokens.some((token) => /minimal|clean/i.test(token))) return "Clean / minimal (heuristic)";
  return "Style unknown — set in production plan";
}
