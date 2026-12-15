import { randomUUID } from "node:crypto";
import type { Prisma } from "@/src/generated/prisma/client";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { withTenantContext } from "@/lib/tenant-context";
import { resolveLocalRendererStatus } from "@/features/ai-video/local-renderer";
import { deleteVideoAssetFiles } from "./media-assets";
import { isLocalVideoWorkerConfigured } from "@/lib/video-worker-queue";
import type { VideoResolution } from "@/features/ai-video/types";
import { VIDEO_CREATION_MODES, type VideoCreationMode } from "@/features/ai-video/modes";
import { mediaKitAssetIds, validateProductionMediaKit, type ProductionMediaKit } from "@/features/video-studio/media-roles";
import { assertVideoProjectReadyForLocalRender } from "./mode-readiness";
import { validateReelCollection, type VideoReelCollection } from "./reel-packaging";
import { researchProviderStatus } from "@/features/ai-media/status";
import {
  emptyReferencePacks,
  referencePackAssetIds,
  validateCategoryPanelSettings,
  validateReferencePacks,
  type CategoryPanelSettings,
  type ProductionReferencePacks,
} from "./reference-packs";
import { emptyTimelineSettings, validateTimelineSettings, type TimelineSettings } from "./timeline-settings";
import { getVideoProductionCategory } from "./production-categories";

export type CaptionCue = { startSeconds: number; endSeconds: number; text: string };
export type ResearchClaim = {
  claim: string;
  sourceUrl: string;
  status: "unchecked" | "supported" | "needs-review";
  checkedBy: string;
  checkedAt: string;
  /** Zero-based storyboard scene indexes this claim supports. */
  sceneIndexes: number[];
  /** Manual entries only unless a research provider is configured and verified. */
  origin: "manual" | "provider";
};
export type VideoSceneGenerationStatus =
  | "not_requested"
  | "conventional_only"
  | "waiting_for_provider"
  | "unavailable"
  | "queued"
  | "running"
  | "succeeded"
  | "failed";

export type VideoScene = {
  /** Stable shot ID; array order is authoritative for shot order. */
  id?: string;
  order?: number;
  title: string;
  durationSeconds: number;
  narration: string;
  visualDirection: string;
  presenterMode: string;
  assetReference: string;
  /** Generated storyboard frame and rendered AI clip, stored as workspace asset IDs. */
  frameAssetReference?: string;
  videoAssetReference?: string;
  /** Count every provider attempt, including failed or rejected generations. */
  generationAttempts?: number;
  /** Provider-reported billed amount converted to INR; estimates are stored separately. */
  costInr?: number;
  reviewStatus?: "pending_review" | "approved" | "changes_requested";
  /** Optional provider override for this shot; blank uses the workspace default. */
  providerId?: string;
  /** Workspace audio asset containing a human-recorded voice clip for this scene. */
  voiceoverAssetReference: string;
  /** Include audio embedded in the selected source video clip. Defaults off for older saved projects. */
  sourceAudioEnabled: boolean;
  sourceAudioVolume: number;
  sourceStartSeconds: number;
  /** Optional exclusive end within the source clip. Null keeps an open end trimmed to the scene duration. */
  sourceEndSeconds: number | null;
  /** How to handle a source clip shorter than the scene slot. */
  shortClipPolicy: "loop" | "freeze" | "error";
  /** Optional timed caption cues relative to the scene start. Narration remains the fallback caption. */
  captionCues: CaptionCue[];
  transition: string;
  /** Editable generation prompt for this scene (planner or manual). */
  generationPrompt?: string;
  cameraInstructions?: string;
  lightingComposition?: string;
  compatibleEngine?: string;
  generationStatus?: VideoSceneGenerationStatus;
};

export type VideoProjectInput = {
  creationMode: VideoCreationMode; title: string; brief: string; researchNotes: string; researchClaims: ResearchClaim[]; reelCollection: VideoReelCollection; durationSeconds: number; purpose: string; videoType: string; visualStyle: string;
  audience: string; industry: string; location: string; language: string; aspectRatio: string; exportResolution: string;
  script: string; scenes: VideoScene[];
  voiceoverSettings: { enabled: boolean; gender: string; style: string; language: string; speed: number; pitch: number; volume: number; pronunciation: Array<{ term: string; pronunciation: string }> };
  presenterSettings: {
    enabled: boolean;
    description: string;
    productionKit?: ProductionMediaKit;
    /** Stable category id (eight active + deferred animation). */
    productionCategoryId?: string;
    referencePacks?: ProductionReferencePacks;
    categoryPanelSettings?: CategoryPanelSettings;
    /** NLE mixer / overlay window — drives conventional FFmpeg mute/volume/overlay. */
    timelineSettings?: TimelineSettings;
    /** AI storyboard workflow metadata. References point to workspace assets, never arbitrary URLs. */
    storyboardWorkflow?: {
      status: "draft" | "storyboard_review" | "approved" | "generating" | "completed" | "failed";
      referenceImageAssetId: string;
      estimatedCostInr: number | null;
      actualCostInr: number;
    };
  };
  subtitleSettings: { enabled: boolean; language: string; style: string };
  musicSettings: { choice: string; volume: number };
  brandingSettings: { enabled: boolean; brandName: string; primaryColor: string; logoReference: string };
};

const resolutions = new Set(["HD", "FULL_HD", "4K"]);
const ratios = new Set(["9:16", "16:9", "1:1", "4:5", "3:2"]);
const jobStatuses = new Set(["WAITING_FOR_PROVIDER", "QUEUED", "RUNNING", "RETRY_WAIT", "SUCCEEDED", "FAILED", "CANCELLED"]);

function object(value: unknown, label: string) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error(`${label} must be valid settings.`);
  return value as Record<string, unknown>;
}
function required(value: unknown, label: string, max: number) {
  if (typeof value !== "string") throw new Error(`${label} is required.`);
  const clean = value.trim();
  if (!clean || clean.length > max) throw new Error(`${label} must be between 1 and ${max} characters.`);
  return clean;
}
function optional(value: unknown, label: string, max: number) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") throw new Error(`${label} must be text.`);
  const clean = value.trim();
  if (clean.length > max) throw new Error(`${label} cannot exceed ${max} characters.`);
  return clean;
}
function flag(value: unknown, label: string) {
  if (typeof value !== "boolean") throw new Error(`${label} must be selected.`);
  return value;
}
function boundedNumber(value: unknown, label: string, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) throw new Error(`${label} must be between ${min} and ${max}.`);
  return value;
}

export function validateVideoProject(value: unknown): VideoProjectInput {
  const input = object(value, "Video project");
  const creationMode = input.creationMode === undefined ? "text-to-video" : optional(input.creationMode, "Video creation mode", 80);
  if (!VIDEO_CREATION_MODES.some((mode) => mode.id === creationMode)) throw new Error("Choose a supported video creation mode.");
  const durationSeconds = boundedNumber(input.durationSeconds, "Video duration", 10, 1800);
  if (!Number.isInteger(durationSeconds)) throw new Error("Video duration must be a whole number of seconds.");
  if (typeof input.exportResolution !== "string" || !resolutions.has(input.exportResolution)) throw new Error("Choose HD, Full HD, or 4K as the requested export target.");
  if (typeof input.aspectRatio !== "string" || !ratios.has(input.aspectRatio)) throw new Error("Choose a supported aspect ratio.");
  if (typeof input.scenes !== "object" || !Array.isArray(input.scenes) || input.scenes.length < 1 || input.scenes.length > 50) throw new Error("A video storyboard must contain between 1 and 50 scenes.");
  const scenes = input.scenes.map((raw, index) => {
    const scene = object(raw, `Scene ${index + 1}`);
    const sceneDuration = boundedNumber(scene.durationSeconds, `Scene ${index + 1} duration`, 1, 1800);
    if (!Number.isInteger(sceneDuration)) throw new Error(`Scene ${index + 1} duration must be a whole number of seconds.`);
    const presenterMode = optional(scene.presenterMode, `Scene ${index + 1} presenter`, 40) || "none";
    if (!new Set(["none", "on-camera", "voiceover"]).has(presenterMode)) throw new Error(`Scene ${index + 1} presenter mode is not supported.`);
    const transition = optional(scene.transition, `Scene ${index + 1} transition`, 40) || "cut";
    if (!new Set(["cut", "fade", "dissolve", "wipe-left", "wipe-right"]).has(transition)) {
      throw new Error(`Scene ${index + 1} transition must be cut, fade, dissolve, wipe-left, or wipe-right.`);
    }
    const shortClipPolicy = optional(scene.shortClipPolicy, `Scene ${index + 1} short-clip policy`, 20) || "loop";
    if (!new Set(["loop", "freeze", "error"]).has(shortClipPolicy)) throw new Error(`Scene ${index + 1} short-clip policy must be loop, freeze, or error.`);
    const sourceStartSeconds = scene.sourceStartSeconds === undefined ? 0 : boundedNumber(scene.sourceStartSeconds, `Scene ${index + 1} clip start`, 0, 1799);
    const sourceEndSeconds = scene.sourceEndSeconds === undefined || scene.sourceEndSeconds === null || scene.sourceEndSeconds === ""
      ? null
      : boundedNumber(scene.sourceEndSeconds, `Scene ${index + 1} clip end`, 0.1, 1800);
    if (sourceEndSeconds !== null && sourceEndSeconds <= sourceStartSeconds) throw new Error(`Scene ${index + 1} clip end must be later than its clip start.`);
    const rawCues = scene.captionCues === undefined ? [] : scene.captionCues;
    if (!Array.isArray(rawCues) || rawCues.length > 40) throw new Error(`Scene ${index + 1} supports at most 40 caption cues.`);
    const captionCues = rawCues.map((raw, cueIndex) => {
      const cue = object(raw, `Scene ${index + 1} caption cue ${cueIndex + 1}`);
      const startSeconds = boundedNumber(cue.startSeconds, `Scene ${index + 1} caption cue ${cueIndex + 1} start`, 0, sceneDuration);
      const endSeconds = boundedNumber(cue.endSeconds, `Scene ${index + 1} caption cue ${cueIndex + 1} end`, 0.1, sceneDuration);
      if (endSeconds <= startSeconds) throw new Error(`Scene ${index + 1} caption cue ${cueIndex + 1} end must be later than its start.`);
      return { startSeconds, endSeconds, text: required(cue.text, `Scene ${index + 1} caption cue ${cueIndex + 1} text`, 280) };
    });
    const generationStatusRaw = optional(scene.generationStatus, `Scene ${index + 1} generation status`, 40);
    const generationStatus = generationStatusRaw
      ? (["not_requested", "conventional_only", "waiting_for_provider", "unavailable", "queued", "running", "succeeded", "failed"].includes(generationStatusRaw)
        ? generationStatusRaw as VideoScene["generationStatus"]
        : (() => { throw new Error(`Scene ${index + 1} generation status is not supported.`); })())
      : "not_requested";
    const reviewStatusRaw = optional(scene.reviewStatus, `Scene ${index + 1} review status`, 40) || "pending_review";
    if (!["pending_review", "approved", "changes_requested"].includes(reviewStatusRaw)) throw new Error(`Scene ${index + 1} review status is not supported.`);
    const sceneId = optional(scene.id, `Scene ${index + 1} ID`, 80) || randomUUID();
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(sceneId)) throw new Error(`Scene ${index + 1} ID may only contain letters, numbers, underscores, and hyphens.`);
    const providerId = optional(scene.providerId, `Scene ${index + 1} provider`, 80);
    if (providerId && !["pruna-p-video", "runway-dev", "fal-minimax-h3-turbo", "fal-kling-v3-4k", "owned-wan-worker"].includes(providerId)) throw new Error(`Scene ${index + 1} provider is not supported.`);
    return {
      id: sceneId,
      order: index + 1,
      title: required(scene.title, `Scene ${index + 1} title`, 120),
      durationSeconds: sceneDuration,
      narration: optional(scene.narration, `Scene ${index + 1} narration`, 3000),
      visualDirection: optional(scene.visualDirection, `Scene ${index + 1} visual direction`, 1500),
      presenterMode,
      assetReference: optional(scene.assetReference, `Scene ${index + 1} asset reference`, 500),
      frameAssetReference: optional(scene.frameAssetReference, `Scene ${index + 1} storyboard frame`, 500),
      videoAssetReference: optional(scene.videoAssetReference, `Scene ${index + 1} generated video`, 500),
      generationAttempts: scene.generationAttempts === undefined ? 0 : boundedNumber(scene.generationAttempts, `Scene ${index + 1} generation attempts`, 0, 1000),
      costInr: scene.costInr === undefined ? 0 : boundedNumber(scene.costInr, `Scene ${index + 1} actual cost`, 0, 1000000),
      reviewStatus: reviewStatusRaw as NonNullable<VideoScene["reviewStatus"]>,
      providerId,
      voiceoverAssetReference: optional(scene.voiceoverAssetReference, `Scene ${index + 1} recorded voiceover`, 500),
      sourceAudioEnabled: scene.sourceAudioEnabled === undefined ? false : flag(scene.sourceAudioEnabled, `Scene ${index + 1} source audio`),
      sourceAudioVolume: scene.sourceAudioVolume === undefined ? 0.75 : boundedNumber(scene.sourceAudioVolume, `Scene ${index + 1} source audio volume`, 0, 1),
      sourceStartSeconds,
      sourceEndSeconds,
      shortClipPolicy: shortClipPolicy as VideoScene["shortClipPolicy"],
      captionCues,
      transition,
      generationPrompt: optional(scene.generationPrompt, `Scene ${index + 1} generation prompt`, 4000),
      cameraInstructions: optional(scene.cameraInstructions, `Scene ${index + 1} camera instructions`, 1000),
      lightingComposition: optional(scene.lightingComposition, `Scene ${index + 1} lighting`, 1000),
      compatibleEngine: optional(scene.compatibleEngine, `Scene ${index + 1} engine`, 120),
      generationStatus,
    };
  });
  if (new Set(scenes.map((scene) => scene.id)).size !== scenes.length) throw new Error("Every storyboard shot must have a unique ID.");
  const totalSceneSeconds = scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
  if (totalSceneSeconds > durationSeconds) throw new Error("Scene durations cannot exceed the total video duration.");

  const rawClaims = input.researchClaims === undefined ? [] : input.researchClaims;
  if (!Array.isArray(rawClaims) || rawClaims.length > 40) throw new Error("Add no more than 40 structured research claims.");
  const researchClaims = rawClaims.map((raw, index) => {
    const claim = object(raw, `Research claim ${index + 1}`);
    const status = optional(claim.status, `Research claim ${index + 1} status`, 40) || "unchecked";
    if (!new Set(["unchecked", "supported", "needs-review"]).has(status)) throw new Error(`Research claim ${index + 1} status is not supported.`);
    const origin = optional(claim.origin, `Research claim ${index + 1} origin`, 20) || "manual";
    if (!new Set(["manual", "provider"]).has(origin)) throw new Error(`Research claim ${index + 1} origin must be manual or provider.`);
    if (origin === "provider" && !researchProviderStatus().configured) {
      throw new Error("Provider-origin research claims require a configured research provider. Enter claims manually instead.");
    }
    const rawIndexes = claim.sceneIndexes === undefined ? [] : claim.sceneIndexes;
    if (!Array.isArray(rawIndexes) || rawIndexes.length > 50) throw new Error(`Research claim ${index + 1} supports at most 50 scene links.`);
    const sceneIndexes = [...new Set(rawIndexes.map((value, sceneIndex) => {
      if (!Number.isInteger(value) || Number(value) < 0 || Number(value) >= scenes.length) {
        throw new Error(`Research claim ${index + 1} scene link ${sceneIndex + 1} must reference an existing storyboard scene.`);
      }
      return Number(value);
    }))];
    return {
      claim: required(claim.claim, `Research claim ${index + 1}`, 500),
      sourceUrl: optional(claim.sourceUrl, `Research claim ${index + 1} source URL`, 1000),
      status: status as ResearchClaim["status"],
      checkedBy: optional(claim.checkedBy, `Research claim ${index + 1} checked by`, 120),
      checkedAt: optional(claim.checkedAt, `Research claim ${index + 1} checked at`, 40),
      sceneIndexes,
      origin: origin as ResearchClaim["origin"],
    };
  });
  const reelCollection = validateReelCollection(input.reelCollection);

  const voice = object(input.voiceoverSettings, "Voiceover");
  const pronunciation = voice.pronunciation === undefined ? [] : voice.pronunciation;
  if (!Array.isArray(pronunciation) || pronunciation.length > 50) throw new Error("Add no more than 50 pronunciation notes.");
  const pronunciationItems = pronunciation.map((raw, index) => {
    const item = object(raw, `Pronunciation note ${index + 1}`);
    return { term: required(item.term, `Pronunciation note ${index + 1} term`, 100), pronunciation: required(item.pronunciation, `Pronunciation note ${index + 1} guide`, 150) };
  });
  const gender = optional(voice.gender, "Voice selection", 20) || "female";
  if (!new Set(["male", "female", "none"]).has(gender)) throw new Error("Choose male, female, or no voiceover.");
  const presenter = object(input.presenterSettings, "Presenter");
  const subtitle = object(input.subtitleSettings, "Subtitle");
  const music = object(input.musicSettings, "Music");
  const branding = object(input.brandingSettings, "Branding");
  const primaryColor = optional(branding.primaryColor, "Brand color", 7) || "#4f46e5";
  if (!/^#[0-9a-f]{6}$/i.test(primaryColor)) throw new Error("Brand color must be a six-digit hex color.");

  return {
    creationMode: creationMode as VideoCreationMode,
    title: required(input.title, "Video title", 120),
    brief: required(input.brief, "Creative brief", 5000),
    researchNotes: optional(input.researchNotes, "Research and fact-check notes", 5000),
    researchClaims,
    reelCollection,
    durationSeconds,
    purpose: required(input.purpose, "Video purpose", 100),
    videoType: required(input.videoType, "Video type", 100),
    visualStyle: required(input.visualStyle, "Visual style", 120),
    audience: required(input.audience, "Audience", 300),
    industry: required(input.industry, "Industry", 120),
    location: optional(input.location, "Location", 200),
    language: required(input.language, "Language", 80),
    aspectRatio: input.aspectRatio,
    exportResolution: input.exportResolution,
    script: optional(input.script, "Script", 20000),
    scenes,
    voiceoverSettings: {
      enabled: flag(voice.enabled, "Voiceover"), gender, style: required(voice.style, "Speaking style", 100),
      language: required(voice.language, "Voice language", 80), speed: boundedNumber(voice.speed, "Voice speed", 0.5, 2),
      pitch: boundedNumber(voice.pitch, "Voice pitch", -12, 12), volume: boundedNumber(voice.volume ?? 1, "Voiceover volume", 0, 1), pronunciation: pronunciationItems,
    },
    presenterSettings: {
      enabled: flag(presenter.enabled, "Presenter"),
      description: optional(presenter.description, "Presenter description", 1000),
      productionKit: validateProductionMediaKit(presenter.productionKit ?? input.productionKit),
      productionCategoryId: (() => {
        const raw = optional(presenter.productionCategoryId, "Production category", 80);
        if (!raw) return "custom-production";
        const category = getVideoProductionCategory(raw);
        if (!category) throw new Error("Choose a supported production category.");
        return category.id;
      })(),
      referencePacks: validateReferencePacks(presenter.referencePacks),
      categoryPanelSettings: validateCategoryPanelSettings(presenter.categoryPanelSettings),
      timelineSettings: validateTimelineSettings(presenter.timelineSettings),
      storyboardWorkflow: (() => {
        const workflow = presenter.storyboardWorkflow === undefined ? {} : object(presenter.storyboardWorkflow, "Storyboard workflow");
        const status = optional(workflow.status, "Storyboard status", 40) || "draft";
        if (!["draft", "storyboard_review", "approved", "generating", "completed", "failed"].includes(status)) throw new Error("Choose a supported storyboard workflow status.");
        const estimatedCostInr = workflow.estimatedCostInr === undefined || workflow.estimatedCostInr === null
          ? null
          : boundedNumber(workflow.estimatedCostInr, "Estimated storyboard cost", 0, 1000000);
        return {
          status: status as NonNullable<VideoProjectInput["presenterSettings"]["storyboardWorkflow"]>["status"],
          referenceImageAssetId: optional(workflow.referenceImageAssetId, "Storyboard reference image", 500),
          estimatedCostInr,
          actualCostInr: workflow.actualCostInr === undefined ? 0 : boundedNumber(workflow.actualCostInr, "Actual storyboard cost", 0, 1000000),
        };
      })(),
    },
    subtitleSettings: { enabled: flag(subtitle.enabled, "Subtitles"), language: required(subtitle.language, "Subtitle language", 80), style: required(subtitle.style, "Subtitle style", 60) },
    musicSettings: { choice: required(music.choice, "Music choice", 80), volume: boundedNumber(music.volume, "Music volume", 0, 1) },
    brandingSettings: { enabled: flag(branding.enabled, "Branding"), brandName: optional(branding.brandName, "Brand name", 120), primaryColor, logoReference: optional(branding.logoReference, "Logo reference", 500) },
  };
}

function jsonValue(value: unknown): Prisma.InputJsonValue { return value as Prisma.InputJsonValue; }

function videoAssetReferences(input: VideoProjectInput) {
  const isUuid = (reference: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(reference);
  const musicAssetId = input.musicSettings.choice.startsWith("asset:") ? input.musicSettings.choice.slice("asset:".length) : "";
  if (musicAssetId && !isUuid(musicAssetId)) throw new Error("Choose a music file from this workspace's media library.");
  const reelSourceId = input.reelCollection.sourceAssetId;
  if (reelSourceId && !isUuid(reelSourceId)) throw new Error("Choose a reel-collection source video from this workspace's media library.");
  const kitIds = mediaKitAssetIds(input.presenterSettings.productionKit || { selected: [] });
  const packIds = referencePackAssetIds(input.presenterSettings.referencePacks || emptyReferencePacks());
  const references = [...new Set([
    ...input.scenes.flatMap((scene) => [scene.assetReference, scene.frameAssetReference || "", scene.videoAssetReference || "", scene.voiceoverAssetReference]),
    ...kitIds,
    ...packIds,
    input.presenterSettings.storyboardWorkflow?.referenceImageAssetId || "",
    musicAssetId,
    reelSourceId,
    isUuid(input.brandingSettings.logoReference) ? input.brandingSettings.logoReference : "",
  ].filter(Boolean))];
  if (references.some((id) => !isUuid(id))) throw new Error("Choose files from this workspace's media library.");
  return { references, isUuid, musicAssetId };
}

async function syncVideoAssetUsage(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  workspaceId: string,
  studio: "VIDEO" | "VIDEO_VERSION",
  recordId: string,
  assetIds: string[],
) {
  const current = await tx.assetUsage.findMany({ where: { organizationId, workspaceId, studio, recordId }, select: { id: true, assetId: true } });
  const keep = new Set(assetIds);
  await tx.assetUsage.deleteMany({ where: { id: { in: current.filter((usage) => !keep.has(usage.assetId)).map((usage) => usage.id) } } });
  for (const assetId of assetIds) await tx.assetUsage.upsert({
    where: { organizationId_workspaceId_assetId_studio_recordId: { organizationId, workspaceId, assetId, studio, recordId } },
    create: { id: randomUUID(), organizationId, workspaceId, assetId, studio, recordId, createdByUserId: userId }, update: {},
  });
}

async function createVideoProjectVersion(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  workspaceId: string,
  projectId: string,
  input: VideoProjectInput,
  assetIds: string[],
) {
  const previous = await tx.videoProjectVersion.aggregate({ where: { organizationId, workspaceId, videoProjectId: projectId }, _max: { versionNumber: true } });
  const version = await tx.videoProjectVersion.create({ data: {
    id: randomUUID(), organizationId, workspaceId, videoProjectId: projectId,
    versionNumber: (previous._max.versionNumber ?? 0) + 1, title: input.title,
    snapshot: jsonValue(input), createdByUserId: userId,
  } });
  await syncVideoAssetUsage(tx, userId, organizationId, workspaceId, "VIDEO_VERSION", version.id, assetIds);
  return version;
}

export async function listVideoProjects(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoProject.findMany({ where: { organizationId, workspaceId }, include: { renderJobs: { orderBy: { createdAt: "desc" } } }, orderBy: { updatedAt: "desc" } });
  });
}

export async function getWorkspaceVideoProject(userId: string, organizationId: string, workspaceId: string, projectId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const project = await tx.videoProject.findFirst({
      where: { id: projectId, organizationId, workspaceId },
      include: { renderJobs: { orderBy: { createdAt: "desc" } } },
    });
    if (!project) return null;
    return validateVideoProject(project);
  });
}

export async function saveVideoProject(userId: string, organizationId: string, workspaceId: string, value: unknown, projectId?: string) {
  const payload = typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const expectedUpdatedAt = typeof payload.expectedUpdatedAt === "string" && payload.expectedUpdatedAt.trim()
    ? payload.expectedUpdatedAt.trim()
    : undefined;
  const input = validateVideoProject(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    if (projectId) {
      const lockedProject = await tx.$queryRaw<Array<{ id: string; updated_at: Date }>>`
        SELECT id, updated_at FROM video_projects
        WHERE id = ${projectId}::uuid AND organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid
        FOR UPDATE`;
      if (!lockedProject.length) throw new Error("Video project not found in this workspace.");
      if (expectedUpdatedAt) {
        const serverStamp = lockedProject[0]!.updated_at.toISOString();
        if (serverStamp !== expectedUpdatedAt) {
          throw new Error("This project was updated elsewhere. Reload the latest version before saving again.");
        }
      }
    }
    const sceneAssetIds = [...new Set(input.scenes.map((scene) => scene.assetReference).filter(Boolean))];
    const frameAssetIds = [...new Set(input.scenes.map((scene) => scene.frameAssetReference || "").filter(Boolean))];
    const generatedVideoAssetIds = [...new Set(input.scenes.map((scene) => scene.videoAssetReference || "").filter(Boolean))];
    const voiceoverAssetIds = [...new Set(input.scenes.map((scene) => scene.voiceoverAssetReference).filter(Boolean))];
    const referenceImageAssetId = input.presenterSettings.storyboardWorkflow?.referenceImageAssetId || "";
    // Older clients stored free-form logo notes here; only a current UUID is treated as a library reference.
    const { references: referencedAssetIds, isUuid, musicAssetId } = videoAssetReferences(input);
    const logoAssetId = isUuid(input.brandingSettings.logoReference) ? input.brandingSettings.logoReference : "";
    const assets = referencedAssetIds.length ? await tx.videoAsset.findMany({
      where: {
        id: { in: referencedAssetIds }, organizationId, workspaceId, isCurrent: true, archivedAt: null,
        OR: projectId ? [{ videoProjectId: null }, { videoProjectId: projectId }] : [{ videoProjectId: null }],
      },
      select: { id: true, mimeType: true },
    }) : [];
    const assetById = new Map(assets.map((asset) => [asset.id, asset]));
    // Tenant/ownership: every library reference (scenes, kit, music, logo, reel source) must resolve in this workspace.
    if (referencedAssetIds.some((id) => !assetById.has(id))) {
      throw new Error("Selected media must belong to this workspace library.");
    }
    if (sceneAssetIds.some((id) => {
      const mime = assetById.get(id)?.mimeType ?? "";
      return !mime.startsWith("image/") && !mime.startsWith("video/");
    })) throw new Error("A scene must use a current image or video file from this workspace.");
    if (frameAssetIds.some((id) => !assetById.get(id)?.mimeType.startsWith("image/"))) throw new Error("Storyboard frames must be current images from this workspace library.");
    if (generatedVideoAssetIds.some((id) => !assetById.get(id)?.mimeType.startsWith("video/"))) throw new Error("Generated scene clips must be current videos from this workspace library.");
    if (referenceImageAssetId && !assetById.get(referenceImageAssetId)?.mimeType.startsWith("image/")) throw new Error("The storyboard consistency reference must be an image from this workspace library.");
    if (voiceoverAssetIds.some((id) => !assetById.get(id)?.mimeType.startsWith("audio/"))) throw new Error("Recorded scene voiceovers must use current audio files from this workspace.");
    if (musicAssetId && !assetById.get(musicAssetId)?.mimeType.startsWith("audio/")) throw new Error("The selected music file is not available as current workspace audio.");
    if (logoAssetId && !assetById.get(logoAssetId)?.mimeType.startsWith("image/")) throw new Error("The brand logo must be a current workspace image.");
    if (input.reelCollection.sourceAssetId) {
      const reelMime = assetById.get(input.reelCollection.sourceAssetId)?.mimeType ?? "";
      if (!reelMime.startsWith("video/")) throw new Error("Reel-collection source must be a current workspace video file.");
    }
    if (projectId) {
      const updated = await tx.videoProject.updateMany({
        where: { id: projectId, organizationId, workspaceId },
        data: {
          creationMode: input.creationMode,
          title: input.title,
          brief: input.brief,
          researchNotes: input.researchNotes,
          durationSeconds: input.durationSeconds,
          purpose: input.purpose,
          videoType: input.videoType,
          visualStyle: input.visualStyle,
          audience: input.audience,
          industry: input.industry,
          location: input.location,
          language: input.language,
          aspectRatio: input.aspectRatio,
          exportResolution: input.exportResolution,
          script: input.script,
          scenes: jsonValue(input.scenes),
          researchClaims: jsonValue(input.researchClaims),
          reelCollection: jsonValue(input.reelCollection),
          voiceoverSettings: jsonValue(input.voiceoverSettings),
          presenterSettings: jsonValue(input.presenterSettings),
          subtitleSettings: jsonValue(input.subtitleSettings),
          musicSettings: jsonValue(input.musicSettings),
          brandingSettings: jsonValue(input.brandingSettings),
        },
      });
      if (!updated.count) throw new Error("Video project not found in this workspace.");
      await syncVideoAssetUsage(tx, userId, organizationId, workspaceId, "VIDEO", projectId, referencedAssetIds);
      await createVideoProjectVersion(tx, userId, organizationId, workspaceId, projectId, input, referencedAssetIds);
      return tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId }, include: { renderJobs: { orderBy: { createdAt: "desc" } } } });
    }
    const created = await tx.videoProject.create({
      data: {
        id: randomUUID(),
        organizationId,
        workspaceId,
        creationMode: input.creationMode,
        title: input.title,
        brief: input.brief,
        researchNotes: input.researchNotes,
        durationSeconds: input.durationSeconds,
        purpose: input.purpose,
        videoType: input.videoType,
        visualStyle: input.visualStyle,
        audience: input.audience,
        industry: input.industry,
        location: input.location,
        language: input.language,
        aspectRatio: input.aspectRatio,
        exportResolution: input.exportResolution,
        script: input.script,
        scenes: jsonValue(input.scenes),
        researchClaims: jsonValue(input.researchClaims),
        reelCollection: jsonValue(input.reelCollection),
        voiceoverSettings: jsonValue(input.voiceoverSettings),
        presenterSettings: jsonValue(input.presenterSettings),
        subtitleSettings: jsonValue(input.subtitleSettings),
        musicSettings: jsonValue(input.musicSettings),
        brandingSettings: jsonValue(input.brandingSettings),
      },
    });
    await syncVideoAssetUsage(tx, userId, organizationId, workspaceId, "VIDEO", created.id, referencedAssetIds);
    await createVideoProjectVersion(tx, userId, organizationId, workspaceId, created.id, input, referencedAssetIds);
    return created;
  });
}

export async function listVideoProjectVersions(userId: string, organizationId: string, workspaceId: string, projectId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const project = await tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId }, select: { id: true } });
    if (!project) throw new Error("Video project not found in this workspace.");
    const versions = await tx.videoProjectVersion.findMany({
      where: { organizationId, workspaceId, videoProjectId: projectId },
      orderBy: { versionNumber: "desc" },
      select: { id: true, versionNumber: true, title: true, snapshot: true, createdAt: true },
    });
    return versions.map((version) => {
      const snapshot = object(version.snapshot, "Saved video version");
      return {
        id: version.id,
        versionNumber: version.versionNumber,
        title: version.title,
        createdAt: version.createdAt,
        durationSeconds: typeof snapshot.durationSeconds === "number" ? snapshot.durationSeconds : null,
        sceneCount: Array.isArray(snapshot.scenes) ? snapshot.scenes.length : 0,
      };
    });
  });
}

export async function restoreVideoProjectVersion(userId: string, organizationId: string, workspaceId: string, projectId: string, versionId: string) {
  const savedVersion = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const version = await tx.videoProjectVersion.findFirst({ where: { id: versionId, organizationId, workspaceId, videoProjectId: projectId }, select: { snapshot: true, versionNumber: true } });
    if (!version) throw new Error("Video version not found in this workspace.");
    return { input: validateVideoProject(version.snapshot), versionNumber: version.versionNumber };
  });
  const project = await saveVideoProject(userId, organizationId, workspaceId, savedVersion.input, projectId);
  return { project, restoredVersionNumber: savedVersion.versionNumber };
}

export async function deleteVideoProject(userId: string, organizationId: string, workspaceId: string, projectId: string) {
  const result = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const versions = await tx.videoProjectVersion.findMany({ where: { organizationId, workspaceId, videoProjectId: projectId }, select: { id: true } });
    const versionIds = versions.map((version) => version.id);
    const assets = await tx.videoAsset.findMany({ where: { organizationId, workspaceId, videoProjectId: projectId }, select: { id: true, storageKey: true } });
    const usages = assets.length ? await tx.assetUsage.findMany({ where: { organizationId, workspaceId, assetId: { in: assets.map((asset) => asset.id) } }, select: { assetId: true, studio: true, recordId: true } }) : [];
    const ownVersionUsageIds = new Set(versionIds);
    const preservedIds = assets.filter((asset) => usages.some((usage) => usage.assetId === asset.id && !(
      (usage.studio === "VIDEO" && usage.recordId === projectId)
      || (usage.studio === "VIDEO_VERSION" && ownVersionUsageIds.has(usage.recordId))
    ))).map((asset) => asset.id);
    if (preservedIds.length) await tx.videoAsset.updateMany({ where: { id: { in: preservedIds }, organizationId, workspaceId, videoProjectId: projectId }, data: { videoProjectId: null } });
    const deletableIds = new Set(assets.filter((asset) => !preservedIds.includes(asset.id)).map((asset) => asset.id));
    const keysForDeletion = assets.filter((asset) => deletableIds.has(asset.id)).map((asset) => asset.storageKey);
    await tx.assetUsage.deleteMany({ where: { organizationId, workspaceId, studio: "VIDEO", recordId: projectId } });
    if (versionIds.length) await tx.assetUsage.deleteMany({ where: { organizationId, workspaceId, studio: "VIDEO_VERSION", recordId: { in: versionIds } } });
    const result = await tx.videoProject.deleteMany({ where: { id: projectId, organizationId, workspaceId } });
    if (!result.count) throw new Error("Video project not found in this workspace.");
    return { keysForDeletion, preservedAssetCount: preservedIds.length };
  });
  const storageCleanupPending = await deleteVideoAssetFiles(result.keysForDeletion);
  return { deleted: true, storageCleanupPending, preservedAssetCount: result.preservedAssetCount };
}

async function queueLocalRenderJob(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    organizationId: string;
    workspaceId: string;
    projectId: string;
    idempotencyKey: string;
    targetResolution: string;
    durationSeconds: number;
    readinessError?: string | null;
    reelId?: string | null;
  },
) {
  const existing = await tx.videoRenderJob.findUnique({
    where: { organizationId_workspaceId_idempotencyKey: { organizationId: input.organizationId, workspaceId: input.workspaceId, idempotencyKey: input.idempotencyKey } },
  });
  if (existing) return existing;
  if (input.readinessError) {
    return tx.videoRenderJob.create({
      data: {
        id: randomUUID(), organizationId: input.organizationId, workspaceId: input.workspaceId, videoProjectId: input.projectId,
        requestedByUserId: input.userId, idempotencyKey: input.idempotencyKey, targetResolution: input.targetResolution,
        providerId: null, reelId: input.reelId ?? null, status: "WAITING_FOR_PROVIDER", progress: 0, errorMessage: input.readinessError,
      },
    });
  }
  const providerStatus = await resolveLocalRendererStatus();
  const supportsResolution = providerStatus.capabilities?.resolutions.includes(input.targetResolution as VideoResolution) ?? false;
  const maxDuration = providerStatus.capabilities?.maxDurationSeconds ?? 0;
  const durationAllowed = maxDuration > 0 && input.durationSeconds <= maxDuration;
  const workerReady = providerStatus.configured && supportsResolution && durationAllowed && isLocalVideoWorkerConfigured();
  return tx.videoRenderJob.create({
    data: {
      id: randomUUID(), organizationId: input.organizationId, workspaceId: input.workspaceId, videoProjectId: input.projectId,
      requestedByUserId: input.userId, idempotencyKey: input.idempotencyKey, targetResolution: input.targetResolution,
      providerId: providerStatus.providerId, reelId: input.reelId ?? null,
      status: workerReady ? "QUEUED" : "WAITING_FOR_PROVIDER",
      progress: 0,
      errorMessage: workerReady ? null : providerStatus.configured && !supportsResolution
        ? `${input.targetResolution} is not enabled by the local renderer on this machine. Choose a reported resolution.`
        : providerStatus.configured && !durationAllowed
          ? `This export is ${input.durationSeconds}s, but the verified local limit on this machine is ${maxDuration}s. Shorten the project or raise the verified limit only after measuring a successful long export.`
          : providerStatus.configured
            ? "FFmpeg is available, but the background render worker is not configured. No render has started."
            : providerStatus.message,
    },
  });
}

export async function createVideoRenderJob(userId: string, organizationId: string, workspaceId: string, projectId: string, idempotencyKey: string) {
  if (!/^[a-zA-Z0-9._:-]{8,128}$/.test(idempotencyKey)) throw new Error("A valid render request key is required.");
  let reservedDuration = 1;
  let reservedResolution = "HD";
  const job = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const project = await tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId } });
    if (!project) throw new Error("Video project not found in this workspace.");
    const validated = validateVideoProject(project);
    reservedDuration = validated.scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
    reservedResolution = validated.exportResolution;
    let readinessError: string | null = null;
    try { assertVideoProjectReadyForLocalRender(validated); }
    catch (error) { readinessError = error instanceof Error ? error.message : "This project is not ready for a conventional local render."; }
    return queueLocalRenderJob(tx, {
      userId, organizationId, workspaceId, projectId, idempotencyKey,
      targetResolution: validated.exportResolution,
      durationSeconds: reservedDuration,
      readinessError,
    });
  });
  try {
    const { estimateRenderUsageUnits, reserveVideoUsage } = await import("./usage");
    await reserveVideoUsage(userId, organizationId, workspaceId, {
      videoProjectId: projectId,
      jobId: job.id,
      jobKind: "RENDER",
      units: estimateRenderUsageUnits(reservedDuration, reservedResolution),
      unitLabel: "render-units",
      note: "Reserved for conventional FFmpeg export; not a payment.",
    });
  } catch {
    // Usage ledger is additive; never block a render if reservation persistence fails.
  }
  return job;
}

/** Queues one conventional export job per reel. Partial failures remain per-reel; this is not AI discovery. */
export async function createReelPackRenderJobs(userId: string, organizationId: string, workspaceId: string, projectId: string, packKey: string) {
  if (!/^[a-zA-Z0-9._:-]{8,128}$/.test(packKey)) throw new Error("A valid reel-pack request key is required.");
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const project = await tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId } });
    if (!project) throw new Error("Video project not found in this workspace.");
    const validated = validateVideoProject(project);
    if (!validated.reelCollection.reels.length || !validated.reelCollection.sourceAssetId) {
      throw new Error("Add a source video and at least one manual reel before requesting reel-pack exports.");
    }
    const jobs = [];
    for (const reel of validated.reelCollection.reels) {
      const durationSeconds = Math.max(1, Math.round(reel.endSeconds - reel.startSeconds));
      jobs.push(await queueLocalRenderJob(tx, {
        userId, organizationId, workspaceId, projectId,
        idempotencyKey: `${packKey}:reel:${reel.id}`,
        targetResolution: reel.exportResolution,
        durationSeconds,
        reelId: reel.id,
        readinessError: null,
      }));
    }
    return jobs;
  });
}

export async function cancelActiveReelPackJobs(userId: string, organizationId: string, workspaceId: string, projectId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const jobs = await tx.videoRenderJob.findMany({
      where: {
        organizationId, workspaceId, videoProjectId: projectId, reelId: { not: null },
        status: { in: ["WAITING_FOR_PROVIDER", "QUEUED", "RUNNING", "RETRY_WAIT"] },
      },
    });
    const updated = [];
    for (const job of jobs) {
      updated.push(await tx.videoRenderJob.update({
        where: { id: job.id },
        data: job.status === "RUNNING" ? { cancelRequestedAt: new Date() } : { status: "CANCELLED", finishedAt: new Date() },
      }));
    }
    return updated;
  });
}

export async function listVideoRenderJobs(userId: string, organizationId: string, workspaceId: string, projectId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const project = await tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId }, select: { id: true } });
    if (!project) throw new Error("Video project not found in this workspace.");
    return tx.videoRenderJob.findMany({ where: { organizationId, workspaceId, videoProjectId: projectId }, orderBy: { createdAt: "desc" } });
  });
}

export async function updateVideoRenderJobState(userId: string, organizationId: string, workspaceId: string, jobId: string, action: "retry" | "cancel") {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const job = await tx.videoRenderJob.findFirst({ where: { id: jobId, organizationId, workspaceId } });
    if (!job) throw new Error("Render job not found in this workspace.");
    if (!jobStatuses.has(job.status)) throw new Error("Render job has an unknown status and cannot be changed safely.");
    if (action === "cancel") {
      if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(job.status)) throw new Error("This render job can no longer be cancelled.");
      const updated = await tx.videoRenderJob.update({ where: { id: job.id }, data: job.status === "RUNNING" ? { cancelRequestedAt: new Date() } : { status: "CANCELLED", finishedAt: new Date() } });
      return updated;
    }
    if (job.status !== "FAILED") throw new Error("Only failed render jobs can be retried.");
    const project = await tx.videoProject.findFirst({ where: { id: job.videoProjectId, organizationId, workspaceId } });
    if (!project) throw new Error("Video project not found in this workspace.");
    const validated = validateVideoProject(project);
    let durationSeconds = validated.scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
    let targetResolution = job.targetResolution;
    if (job.reelId) {
      const reel = validated.reelCollection.reels.find((item) => item.id === job.reelId);
      if (!reel) throw new Error("The reel for this render job no longer exists on the project.");
      durationSeconds = Math.max(1, Math.round(reel.endSeconds - reel.startSeconds));
      targetResolution = reel.exportResolution;
    }
    const providerStatus = await resolveLocalRendererStatus();
    const supportsResolution = providerStatus.capabilities?.resolutions.includes(targetResolution as VideoResolution) ?? false;
    const maxDuration = providerStatus.capabilities?.maxDurationSeconds ?? 0;
    const durationAllowed = maxDuration > 0 && durationSeconds <= maxDuration;
    const workerReady = providerStatus.configured && supportsResolution && durationAllowed && isLocalVideoWorkerConfigured();
    return tx.videoRenderJob.update({
      where: { id: job.id },
      data: {
        status: workerReady ? "QUEUED" : "WAITING_FOR_PROVIDER",
        providerId: providerStatus.providerId,
        targetResolution,
        errorMessage: workerReady ? null : providerStatus.configured && !supportsResolution
          ? `${targetResolution} is not enabled by the local renderer on this machine. Choose a reported resolution.`
          : providerStatus.configured && !durationAllowed
            ? `This export is ${durationSeconds}s, but the verified local limit on this machine is ${maxDuration}s.`
            : providerStatus.configured
              ? "FFmpeg is available, but the background render worker is not configured. No render has started."
              : providerStatus.message,
        progress: 0,
        cancelRequestedAt: null,
        startedAt: null,
        finishedAt: null,
        nextAttemptAt: null,
        workerLeaseExpiresAt: null,
        outputAssetId: null,
        requestedByUserId: userId,
      },
    });
  });
}
