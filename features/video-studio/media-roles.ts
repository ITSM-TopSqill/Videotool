/** Asset roles for production planning — uses existing workspace VideoAsset IDs (no duplicate storage). */

export const MEDIA_ASSET_ROLES = [
  "primary-image",
  "product-photo",
  "character-reference",
  "style-reference",
  "logo",
  "b-roll-video",
  "source-video",
  "voice-audio",
  "music-audio",
  "reference-other",
] as const;

export type MediaAssetRole = (typeof MEDIA_ASSET_ROLES)[number];

export type SelectedMediaItem = {
  assetId: string;
  role: MediaAssetRole;
  /** Optional human note / override for understanding. */
  manualDescription?: string;
  /** Scene indexes (0-based) this asset is assigned to; empty = library pool only. */
  sceneIndexes?: number[];
};

export type ProductionMediaKit = {
  selected: SelectedMediaItem[];
  /** Last media-understanding snapshot (manual + metadata heuristics). */
  understanding?: MediaUnderstandingReport | null;
  /** Prompt enhancement versions (editable). */
  promptVersions?: PromptVersionRecord[];
  activePromptVersionId?: string | null;
  qualityPreference?: QualityPreferenceId | null;
};

export type MediaUnderstandingReport = {
  analyzedAt: string;
  automatedVisionAvailable: false;
  honesty: string;
  items: Array<{
    assetId: string;
    role: MediaAssetRole;
    mimeType: string;
    originalName: string;
    kind: "image" | "video" | "audio" | "document" | "other";
    mainSubjects: string[];
    objectsAndProducts: string[];
    environment: string;
    visualStyle: string;
    composition: string;
    imageQualityNotes: string;
    videoDurationSeconds: number | null;
    sceneChangeNotes: string;
    audioSpeechNotes: string;
    manualDescription: string;
    source: "metadata-heuristic" | "manual";
  }>;
};

export type PromptEnhancementSource = "structured-template" | "local-ollama";

export type PromptVersionRecord = {
  id: string;
  label: string;
  createdAt: string;
  /** Never claim structured templates are AI-generated. */
  enhancementSource: PromptEnhancementSource;
  honestyNotice: string;
  originalPrompt: string;
  improvedProfessional: string;
  cinematic: string;
  maximumQuality: string;
  negativePrompt: string;
  cameraInstructions: string;
  lightingComposition: string;
  subjectConsistency: string;
  motionInstructions: string;
  audioNarrationSuggestions: string;
  scenePrompts: Array<{ sceneIndex: number; prompt: string }>;
};

export type QualityPreferenceId = "HD" | "FULL_HD" | "UHD_4K" | "BEST_AVAILABLE";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isMediaAssetRole(value: string): value is MediaAssetRole {
  return (MEDIA_ASSET_ROLES as readonly string[]).includes(value);
}

export function validateProductionMediaKit(raw: unknown): ProductionMediaKit {
  if (raw === undefined || raw === null || raw === "") {
    return { selected: [], understanding: null, promptVersions: [], activePromptVersionId: null, qualityPreference: null };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("Production media kit must be an object.");
  const input = raw as Record<string, unknown>;
  const selectedRaw = input.selected === undefined ? [] : input.selected;
  if (!Array.isArray(selectedRaw) || selectedRaw.length > 48) throw new Error("Select at most 48 library assets for a production kit.");
  const selected: SelectedMediaItem[] = selectedRaw.map((item, index) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) throw new Error(`Media selection ${index + 1} is invalid.`);
    const row = item as Record<string, unknown>;
    const assetId = typeof row.assetId === "string" ? row.assetId.trim() : "";
    if (!UUID_RE.test(assetId)) throw new Error(`Media selection ${index + 1} must reference a workspace library asset.`);
    const role = typeof row.role === "string" ? row.role.trim() : "";
    if (!isMediaAssetRole(role)) throw new Error(`Media selection ${index + 1} has an unsupported role.`);
    const manualDescription = typeof row.manualDescription === "string" ? row.manualDescription.trim().slice(0, 1000) : "";
    const sceneIndexesRaw = row.sceneIndexes === undefined ? [] : row.sceneIndexes;
    if (!Array.isArray(sceneIndexesRaw) || sceneIndexesRaw.length > 50) throw new Error(`Media selection ${index + 1} scene assignments are invalid.`);
    const sceneIndexes = [...new Set(sceneIndexesRaw.map((value) => {
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 49) {
        throw new Error(`Media selection ${index + 1} has an invalid scene index.`);
      }
      return value;
    }))];
    return { assetId, role, manualDescription: manualDescription || undefined, sceneIndexes };
  });
  const ids = selected.map((item) => item.assetId);
  if (new Set(ids).size !== ids.length) throw new Error("Each library asset can appear once in the production media kit.");

  const qualityPreference =
    input.qualityPreference === "HD" || input.qualityPreference === "FULL_HD" || input.qualityPreference === "UHD_4K" || input.qualityPreference === "BEST_AVAILABLE"
      ? input.qualityPreference
      : null;

  const promptVersions = Array.isArray(input.promptVersions)
    ? (input.promptVersions as PromptVersionRecord[]).slice(0, 30).map((version) => normalizePromptVersion(version))
    : [];

  return {
    selected,
    understanding: (input.understanding as MediaUnderstandingReport | null | undefined) ?? null,
    promptVersions,
    activePromptVersionId: typeof input.activePromptVersionId === "string" ? input.activePromptVersionId : null,
    qualityPreference,
  };
}

function normalizePromptVersion(raw: PromptVersionRecord): PromptVersionRecord {
  const source = raw.enhancementSource === "local-ollama" ? "local-ollama" as const : "structured-template" as const;
  return {
    ...raw,
    enhancementSource: source,
    honestyNotice: typeof raw.honestyNotice === "string" && raw.honestyNotice.trim()
      ? raw.honestyNotice
      : source === "local-ollama"
        ? "Local Ollama draft — review before spend."
        : "Structured template draft — not AI-generated.",
  };
}

export function mediaKitAssetIds(kit: ProductionMediaKit): string[] {
  return [...new Set(kit.selected.map((item) => item.assetId))];
}

export function inferDefaultRole(mimeType: string, originalName = ""): MediaAssetRole {
  const name = originalName.toLowerCase();
  if (mimeType.startsWith("audio/")) return /music|bed|score/i.test(name) ? "music-audio" : "voice-audio";
  if (mimeType.startsWith("video/")) return /b-?roll|cutaway/i.test(name) ? "b-roll-video" : "source-video";
  if (/logo|wordmark|brand/i.test(name)) return "logo";
  if (/product|packshot|sku/i.test(name)) return "product-photo";
  if (/character|avatar|talent|portrait|face/i.test(name)) return "character-reference";
  if (/style|moodboard|look|palette|anime|cartoon/i.test(name)) return "style-reference";
  if (mimeType.startsWith("image/")) return "primary-image";
  return "reference-other";
}
