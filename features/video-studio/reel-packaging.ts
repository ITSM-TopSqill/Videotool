import type { CaptionCue, VideoProjectInput, VideoScene } from "./service";
import type { VideoHighlightRange } from "./long-video-highlights";

function randomUUID(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    const nibble = char === "x" ? value : ((value & 0x3) | 0x8);
    return nibble.toString(16);
  });
}

export type VideoReel = {
  id: string;
  title: string;
  startSeconds: number;
  endSeconds: number;
  aspectRatio: string;
  exportResolution: string;
  narration: string;
  captionCues: CaptionCue[];
  brandingEnabled: boolean;
  sortOrder: number;
};

export type VideoReelCollection = {
  sourceAssetId: string;
  reels: VideoReel[];
};

const emptyCollection = (): VideoReelCollection => ({ sourceAssetId: "", reels: [] });
const ratios = new Set(["9:16", "16:9", "1:1", "4:5", "3:2"]);
const resolutions = new Set(["HD", "FULL_HD", "4K"]);

function object(value: unknown, label: string) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${label} must be an object.`);
  return value as Record<string, unknown>;
}

export function validateReelCollection(value: unknown): VideoReelCollection {
  if (value === undefined || value === null || value === "") return emptyCollection();
  const input = object(value, "Reel collection");
  const sourceAssetId = typeof input.sourceAssetId === "string" ? input.sourceAssetId.trim() : "";
  const rawReels = input.reels === undefined ? [] : input.reels;
  if (!Array.isArray(rawReels) || rawReels.length > 40) throw new Error("A reel collection supports at most 40 reels.");
  const reels = rawReels.map((raw, index) => {
    const reel = object(raw, `Reel ${index + 1}`);
    const id = typeof reel.id === "string" && /^[0-9a-f-]{36}$/i.test(reel.id) ? reel.id : randomUUID();
    const startSeconds = Number(reel.startSeconds);
    const endSeconds = Number(reel.endSeconds);
    if (!Number.isFinite(startSeconds) || startSeconds < 0) throw new Error(`Reel ${index + 1} start must be zero or greater.`);
    if (!Number.isFinite(endSeconds) || endSeconds <= startSeconds) throw new Error(`Reel ${index + 1} end must be later than its start.`);
    if (endSeconds - startSeconds > 1800) throw new Error(`Reel ${index + 1} cannot exceed 30 minutes.`);
    const aspectRatio = typeof reel.aspectRatio === "string" ? reel.aspectRatio : "9:16";
    const exportResolution = typeof reel.exportResolution === "string" ? reel.exportResolution : "HD";
    if (!ratios.has(aspectRatio)) throw new Error(`Reel ${index + 1} aspect ratio is not supported.`);
    if (!resolutions.has(exportResolution)) throw new Error(`Reel ${index + 1} export resolution is not supported.`);
    const rawCues = reel.captionCues === undefined ? [] : reel.captionCues;
    if (!Array.isArray(rawCues) || rawCues.length > 40) throw new Error(`Reel ${index + 1} supports at most 40 caption cues.`);
    const duration = endSeconds - startSeconds;
    const captionCues = rawCues.map((cueRaw, cueIndex) => {
      const cue = object(cueRaw, `Reel ${index + 1} caption ${cueIndex + 1}`);
      const cueStart = Number(cue.startSeconds);
      const cueEnd = Number(cue.endSeconds);
      if (!Number.isFinite(cueStart) || cueStart < 0 || cueStart > duration) throw new Error(`Reel ${index + 1} caption ${cueIndex + 1} start is invalid.`);
      if (!Number.isFinite(cueEnd) || cueEnd <= cueStart || cueEnd > duration) throw new Error(`Reel ${index + 1} caption ${cueIndex + 1} end is invalid.`);
      const text = typeof cue.text === "string" ? cue.text.trim() : "";
      if (!text || text.length > 280) throw new Error(`Reel ${index + 1} caption ${cueIndex + 1} text is required.`);
      return { startSeconds: cueStart, endSeconds: cueEnd, text };
    });
    return {
      id,
      title: (typeof reel.title === "string" ? reel.title.trim() : "") || `Reel ${index + 1}`,
      startSeconds: Number(startSeconds.toFixed(3)),
      endSeconds: Number(endSeconds.toFixed(3)),
      aspectRatio,
      exportResolution,
      narration: typeof reel.narration === "string" ? reel.narration.trim().slice(0, 3000) : "",
      captionCues,
      brandingEnabled: reel.brandingEnabled === undefined ? true : Boolean(reel.brandingEnabled),
      sortOrder: Number.isInteger(reel.sortOrder) ? Number(reel.sortOrder) : index,
    } satisfies VideoReel;
  }).sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title));
  return { sourceAssetId, reels };
}

/** Builds or replaces the reel collection from manual highlight ranges. Never claims AI discovery. */
export function buildReelCollectionFromHighlights(
  sourceAssetId: string,
  ranges: VideoHighlightRange[],
  defaults: { aspectRatio?: string; exportResolution?: string; brandingEnabled?: boolean } = {},
): VideoReelCollection {
  if (!sourceAssetId.trim()) throw new Error("Choose the long source video from this workspace library.");
  if (!ranges.length) throw new Error("Add at least one manual highlight range.");
  const reels = ranges.map((range, index) => {
    if (!Number.isFinite(range.startSeconds) || range.startSeconds < 0) throw new Error(`Highlight ${index + 1} start must be zero or greater.`);
    if (!Number.isFinite(range.endSeconds) || range.endSeconds <= range.startSeconds) throw new Error(`Highlight ${index + 1} end must be later than its start.`);
    return {
      id: randomUUID(),
      title: (range.title.trim() || `Reel ${index + 1}`).slice(0, 120),
      startSeconds: Number(range.startSeconds.toFixed(3)),
      endSeconds: Number(range.endSeconds.toFixed(3)),
      aspectRatio: defaults.aspectRatio ?? "9:16",
      exportResolution: defaults.exportResolution ?? "HD",
      narration: (range.narration ?? "").trim().slice(0, 3000),
      captionCues: [] as CaptionCue[],
      brandingEnabled: defaults.brandingEnabled ?? true,
      sortOrder: index,
    } satisfies VideoReel;
  });
  return validateReelCollection({ sourceAssetId, reels });
}

export function reorderReelCollection(collection: VideoReelCollection, fromIndex: number, toIndex: number): VideoReelCollection {
  if (fromIndex < 0 || toIndex < 0 || fromIndex >= collection.reels.length || toIndex >= collection.reels.length) {
    throw new Error("Choose valid reel positions to reorder.");
  }
  const next = [...collection.reels];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved!);
  return validateReelCollection({
    sourceAssetId: collection.sourceAssetId,
    reels: next.map((reel, index) => ({ ...reel, sortOrder: index })),
  });
}

export function deleteReel(collection: VideoReelCollection, reelId: string): VideoReelCollection {
  const reels = collection.reels.filter((reel) => reel.id !== reelId).map((reel, index) => ({ ...reel, sortOrder: index }));
  return validateReelCollection({ sourceAssetId: collection.sourceAssetId, reels });
}

export function updateReel(collection: VideoReelCollection, reelId: string, patch: Partial<VideoReel>): VideoReelCollection {
  const reels = collection.reels.map((reel) => reel.id === reelId ? { ...reel, ...patch, id: reel.id } : reel);
  if (!reels.some((reel) => reel.id === reelId)) throw new Error("Reel not found in this collection.");
  return validateReelCollection({ sourceAssetId: collection.sourceAssetId, reels });
}

/** Converts one reel into a temporary single-scene project for conventional FFmpeg assembly. */
export function projectSnapshotForReel(project: VideoProjectInput, reel: VideoReel): VideoProjectInput {
  if (!project.reelCollection.sourceAssetId && !project.reelCollection.reels.length) {
    throw new Error("This project has no reel collection to export.");
  }
  const sourceAssetId = project.reelCollection.sourceAssetId;
  if (!sourceAssetId) throw new Error("Choose a source video for the reel collection before exporting.");
  const durationSeconds = Math.max(1, Math.round(reel.endSeconds - reel.startSeconds));
  const scene: VideoScene = {
    title: reel.title.slice(0, 120),
    durationSeconds,
    narration: reel.narration,
    visualDirection: `Manual reel from ${reel.startSeconds.toFixed(1)}s to ${reel.endSeconds.toFixed(1)}s (not AI discovery).`,
    presenterMode: "none",
    assetReference: sourceAssetId,
    voiceoverAssetReference: "",
    sourceAudioEnabled: true,
    sourceAudioVolume: 0.85,
    sourceStartSeconds: reel.startSeconds,
    sourceEndSeconds: reel.endSeconds,
    shortClipPolicy: "error",
    captionCues: reel.captionCues,
    transition: "cut",
  };
  return {
    ...project,
    title: `${project.title} · ${reel.title}`.slice(0, 120),
    creationMode: "long-video-repurposing",
    durationSeconds: Math.max(10, durationSeconds),
    aspectRatio: reel.aspectRatio,
    exportResolution: reel.exportResolution,
    scenes: [scene],
    brandingSettings: { ...project.brandingSettings, enabled: reel.brandingEnabled && project.brandingSettings.enabled },
    subtitleSettings: { ...project.subtitleSettings, enabled: project.subtitleSettings.enabled || reel.captionCues.length > 0 || Boolean(reel.narration) },
  };
}

export function summarizeReelPackProgress(reels: VideoReel[], jobs: Array<{ id: string; reelId: string | null; status: string; progress: number; outputAssetId: string | null; errorMessage: string | null }>) {
  const byReel = new Map(jobs.filter((job) => job.reelId).map((job) => [job.reelId!, job]));
  const items = reels.map((reel) => {
    const job = byReel.get(reel.id);
    return {
      reelId: reel.id,
      title: reel.title,
      status: job?.status ?? "NOT_QUEUED",
      progress: job?.progress ?? 0,
      jobId: job?.id ?? null,
      outputAssetId: job?.outputAssetId ?? null,
      errorMessage: job?.errorMessage ?? null,
    };
  });
  const totals = items.reduce(
    (summary, item) => {
      summary.total += 1;
      if (item.status === "SUCCEEDED") summary.succeeded += 1;
      else if (item.status === "FAILED" || item.status === "CANCELLED") summary.failed += 1;
      else if (["QUEUED", "RUNNING", "RETRY_WAIT", "WAITING_FOR_PROVIDER"].includes(item.status)) summary.active += 1;
      else summary.idle += 1;
      summary.progressSum += item.status === "SUCCEEDED" ? 100 : item.progress;
      return summary;
    },
    { total: 0, succeeded: 0, failed: 0, active: 0, idle: 0, progressSum: 0 },
  );
  return {
    items,
    overallProgress: totals.total ? Math.floor(totals.progressSum / totals.total) : 0,
    totals,
  };
}
