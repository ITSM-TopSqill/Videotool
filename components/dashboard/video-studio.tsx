"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { PageNavActions } from "@/components/navigation/page-nav-actions";
import "@/app/video-studio.css";
import type { ResearchClaim, VideoProjectInput, VideoScene } from "@/features/video-studio/service";
import type { VideoProviderStatus } from "@/features/ai-video/types";
import { getVideoModeCapabilities, VIDEO_CREATION_MODES } from "@/features/ai-video/modes";
import { buildScenesFromHighlightRanges } from "@/features/video-studio/long-video-highlights";
import { buildReelCollectionFromHighlights, deleteReel, reorderReelCollection, summarizeReelPackProgress, updateReel, type VideoReelCollection } from "@/features/video-studio/reel-packaging";
import { parseTranscriptCuesFromText, scoreHighlightsFromTranscript } from "@/features/video-studio/transcript-highlights";
import { runProjectQualityCheck } from "@/features/video-studio/project-quality-check";
import { isStaleProjectConflict, shouldApplySaveResult } from "@/features/video-studio/save-concurrency";
import { applyScriptToSceneNarrations, duplicateVideoScene, fitSceneDurationsToTarget, getVideoTimeline, moveVideoScene } from "@/features/video-studio/scenes";
import { clampGenerationDurationSeconds, coerceExportResolutionForProvider } from "@/features/video-studio/generation-limits";
import {
  applyMixerToTimelineSettings,
  buildMultiTrackTimeline,
  clampPlayheadSeconds,
  mergeAdjacentVideoScenes,
  playheadFromClickRatio,
  reorderVideoScene,
  rippleDeleteVideoScene,
  setSceneTransition,
  sceneIndexAtPlayhead,
  snapPlayheadToNearestSceneStart,
  splitVideoScene,
  toggleTimelineTrackMute,
  trimVideoScene,
  type TimelineTrackKind,
} from "@/features/video-studio/editing";
import { previewSceneStarts } from "@/features/video-studio/preview-parity";
import {
  upsertKeyframe,
} from "@/features/video-studio/keyframes";
import { previewOverlayAtTime } from "@/features/video-studio/preview-parity";
import {
  assignKitAssetsToScenes,
  describeConventionalProductionReadiness,
  seedCaptionsFromNarration,
} from "@/features/video-studio/production-edit-helpers";
import {
  peakIndexAtSeconds,
  scrubWaveformToSeconds,
  syntheticWaveformPeaks,
  waveformSvgPath,
  type WaveformPeaks,
} from "@/features/video-studio/waveform-ui";
import { evaluateCategoryScorecard } from "@/features/video-studio/quality-scorecards";
import { applyWorkspaceBrandKit } from "@/features/video-studio/brand-kit";
import { buildProductImageMarketingScenes } from "@/features/video-studio/product-image-marketing";
import { buildImageSequenceScenes } from "@/features/video-studio/image-sequence";
import { composeImageToVideoGenerationPrompt, listImageToVideoCameraOptions } from "@/features/video-studio/image-to-video";
import { buildVideoToVideoScenes } from "@/features/video-studio/video-to-video";
import { buildClipToVideoScenes } from "@/features/video-studio/clip-to-video";
import { VIDEO_DELIVERY_PRESETS, applyVideoDeliveryPreset, type VideoDeliveryPreset } from "@/features/video-studio/delivery-presets";
import { VIDEO_PRODUCTION_CATEGORIES } from "@/features/video-studio/production-categories";
import { estimatePrunaStoryboardCost } from "@/features/video-studio/generation-cost-estimate";
import type { ProductionPlan } from "@/features/video-studio/production-planner";
import {
  EMPTY_CATEGORY_PANEL_SETTINGS,
  emptyReferencePacks,
  type CategoryPanelSettings,
  type ProductionReferencePacks,
  type ReferenceEntry,
} from "@/features/video-studio/reference-packs";
import {
  emptyTimelineSettings,
  type TimelineSettings,
} from "@/features/video-studio/timeline-settings";
import {
  buildRecoverableDraft,
  clearDraftFromStorage,
  readDraftFromStorage,
  writeDraftToStorage,
} from "@/features/video-studio/draft-recovery";
import {
  inferDefaultRole,
  MEDIA_ASSET_ROLES,
  type MediaAssetRole,
  type MediaUnderstandingReport,
  type ProductionMediaKit,
  type PromptVersionRecord,
  type QualityPreferenceId,
  type SelectedMediaItem,
} from "@/features/video-studio/media-roles";
import { QUALITY_TIERS } from "@/features/video-studio/quality-tiers";
import {
  AVATAR_CATALOG,
  CREATE_HUB_MODES,
  VOICE_CATALOG,
  isAvatarTagged,
  libraryTagForMime,
  type AvatarCatalogEntry,
  type CreateHubMode,
  type VoiceCatalogEntry,
} from "@/features/video-studio/studio-catalogs";
import {
  VIDEO_FOCUS_HUB_MODES,
  VIDEO_FOCUS_STUDIO_NAV,
  VIDEO_PRODUCT_FOCUS,
} from "@/lib/product-focus";
import {
  DIRECTOR_STARTER_CHIPS,
  emptyDirectorSlots,
  openingDirectorMessage,
  processDirectorTurn,
  slotsToEditorFields,
  type DirectorChatMessage,
  type DirectorChatPhase,
  type DirectorChatSlots,
  type DirectorSlotKey,
} from "@/features/video-studio/director-chat";
import {
  STUDIO_TEMPLATE_CATEGORIES,
  STUDIO_TEMPLATES,
  templatesForCategory,
  type StudioTemplate,
  type StudioTemplateCategoryId,
} from "@/features/video-studio/studio-templates";
import type { VideoGenerationProviderStatus } from "@/features/ai-video/types";
import type { MediaProviderStatus } from "@/features/ai-media/types";

type StudioNav =
  | "modes"
  | "brief"
  | "script"
  | "storyboard"
  | "media"
  | "libraries"
  | "voice"
  | "export"
  | "jobs"
  | "qc"
  | "templates"
  | "projects"
  | "brand"
  | "chat";

type LibraryTab = "avatars" | "images" | "voices" | "videos";
type PreviewMode = "storyboard" | "export";
type StudioModality = "video" | "image" | "audio" | "character" | "world";
type ToolsChatMode = "tools" | "chat";

type LayerCSampleRow = {
  sampleId: string;
  title: string;
  categoryId: string;
  categoryName: string;
  mediaKind: string;
  available: boolean;
  expectedSha256: string;
  measuredSha256?: string;
  hashMatchesExpected?: boolean;
  mediaUrl?: string;
  layerA?: Record<string, unknown> | null;
  layerB?: Record<string, unknown> | null;
  humanChecklist?: Array<{ gateId: string; label: string; required: boolean; result: "pass" | "fail" | "not_evaluated" }>;
  persistedReview?: { decision: string; qualityVerified: boolean; reviewedBy: string; reviewedAt: string; evidenceNotes: string; invalidated?: boolean } | null;
  qualityVerified: boolean;
  honesty: string;
  scorecardStatus?: string | null;
};

type VideoJob = { id: string; status: string; progress: number; attemptCount: number; errorMessage: string | null; targetResolution: string; cancelRequestedAt: string | null; outputAssetId: string | null; reelId?: string | null };
type VideoVersion = { id: string; versionNumber: number; title: string; createdAt: string; durationSeconds: number | null; sceneCount: number };
type VideoProject = VideoProjectInput & { id: string; updatedAt: string; renderJobs: VideoJob[] };
type Editor = VideoProjectInput & { id?: string; updatedAt?: string; renderJobs?: VideoJob[] };
type JsonObject = Record<string, unknown>;
type VideoAsset = { id: string; videoProjectId: string | null; category: string; originalName: string; mimeType: string; sizeBytes: number; checksumSha256: string; description?: string; tags?: string[]; createdAt: string };
type WorkspaceBrand = { id: string; name: string; description: string; audience: string; voice: string };
type GenerationJob = { id: string; status: string; progress: number; mode: string; prompt: string; errorMessage: string | null; cancelRequestedAt: string | null; outputAssetId: string | null };
type UsageSummary = { reserved: number; settled: number; refunded: number; byKind: Record<string, number> };
type VideoProviderOption = { id: string; label: string; configured: boolean; approved: boolean; ready: boolean; message: string; pricing: string; capabilities: VideoGenerationProviderStatus["capabilities"] };


function blankScene(title = "Opening scene"): VideoScene {
  return {
    title, durationSeconds: 10, narration: "", visualDirection: "", presenterMode: "none", assetReference: "",
    voiceoverAssetReference: "", sourceAudioEnabled: false, sourceAudioVolume: 0.75, sourceStartSeconds: 0,
    sourceEndSeconds: null, shortClipPolicy: "loop", captionCues: [], transition: "cut",
    generationPrompt: "", cameraInstructions: "", lightingComposition: "", compatibleEngine: "ffmpeg-conventional",
    generationStatus: "not_requested",
  };
}

function normalizeScene(scene: Partial<VideoScene> & Pick<VideoScene, "title" | "durationSeconds">): VideoScene {
  return {
    ...blankScene(scene.title),
    ...scene,
    id: scene.id || globalThis.crypto?.randomUUID?.() || `shot-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    voiceoverAssetReference: scene.voiceoverAssetReference ?? "",
    sourceAudioEnabled: scene.sourceAudioEnabled ?? false,
    sourceAudioVolume: scene.sourceAudioVolume ?? 0.75,
    sourceStartSeconds: scene.sourceStartSeconds ?? 0,
    sourceEndSeconds: scene.sourceEndSeconds ?? null,
    shortClipPolicy: scene.shortClipPolicy ?? "loop",
    captionCues: scene.captionCues ?? [],
  };
}

const emptyReelCollection = (): VideoReelCollection => ({ sourceAssetId: "", reels: [] });

const blankEditor: Editor = {
  creationMode: "text-to-video",
  title: "Untitled video",
  brief: "A short vertical video introducing the product, ending with a clear call to action.",
  researchNotes: "",
  researchClaims: [],
  reelCollection: emptyReelCollection(),
  durationSeconds: 30, purpose: "Brand awareness", videoType: "Short-form social video", visualStyle: "Cinematic",
  audience: "General audience", industry: "General Business", location: "", language: "English", aspectRatio: "9:16",
  exportResolution: "FULL_HD", script: "", scenes: [blankScene()],
  voiceoverSettings: { enabled: false, gender: "female", style: "Warm and conversational", language: "Indian English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
  presenterSettings: {
    enabled: false,
    description: "",
    productionKit: { selected: [], understanding: null, promptVersions: [], activePromptVersionId: null, qualityPreference: "BEST_AVAILABLE" },
    productionCategoryId: "custom-production",
    referencePacks: emptyReferencePacks(),
    categoryPanelSettings: { ...EMPTY_CATEGORY_PANEL_SETTINGS },
    timelineSettings: emptyTimelineSettings(),
    storyboardWorkflow: { status: "draft", referenceImageAssetId: "", estimatedCostInr: null, actualCostInr: 0 },
  },
  subtitleSettings: { enabled: true, language: "English", style: "Clean" },
  musicSettings: { choice: "none", volume: 0.2 }, brandingSettings: { enabled: false, brandName: "", primaryColor: "#4f46e5", logoReference: "" },
};

async function readJson(response: Response): Promise<JsonObject> {
  const value: unknown = await response.json();
  if (!response.ok) {
    const message = typeof value === "object" && value !== null && "error" in value && typeof value.error === "string" ? value.error : "The request could not be completed.";
    throw new Error(message);
  }
  return value as JsonObject;
}

/** Human label for inspector media rows — hide raw job filename spam when we can. */
function friendlyMediaLabel(asset: Pick<VideoAsset, "originalName" | "mimeType" | "tags">): string {
  const name = asset.originalName;
  const sceneStill = /^text-to-video-scene-(\d+)\.(png|jpe?g|webp)$/i.exec(name);
  if (sceneStill) return `Scene ${Number(sceneStill[1])} still`;
  const taggedScene = (asset.tags || []).find((tag) => /^scene-(\d+)$/i.test(tag));
  if (taggedScene) {
    const n = /^scene-(\d+)$/i.exec(taggedScene)?.[1];
    if (n) return `Scene ${Number(n)} still`;
  }
  if (asset.mimeType.startsWith("video/")) return name.replace(/\.[a-z0-9]+$/i, "") || "Video clip";
  if (asset.mimeType.startsWith("audio/")) return name.replace(/\.[a-z0-9]+$/i, "") || "Audio";
  return name.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ") || name;
}

type InspectorMediaGroup = {
  key: string;
  label: string;
  latest: VideoAsset;
  items: VideoAsset[];
};

function groupInspectorMedia(assets: VideoAsset[]): InspectorMediaGroup[] {
  const groups = new Map<string, VideoAsset[]>();
  for (const asset of assets) {
    if (asset.category === "EXPORT") continue;
    const key = asset.originalName.trim().toLowerCase() || asset.id;
    const list = groups.get(key) || [];
    list.push(asset);
    groups.set(key, list);
  }
  return [...groups.entries()]
    .map(([key, items]) => {
      const sorted = [...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const latest = sorted[0]!;
      return { key, label: friendlyMediaLabel(latest), latest, items: sorted };
    })
    .sort((a, b) => b.latest.createdAt.localeCompare(a.latest.createdAt));
}

export default function VideoStudio({ organizationId, workspaceId }: { organizationId: string; workspaceId: string }) {
  const base = `/api/organizations/${encodeURIComponent(organizationId)}/workspaces/${encodeURIComponent(workspaceId)}`;
  const projectsEndpoint = `${base}/video-projects`;
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [editor, setEditor] = useState<Editor>(blankEditor);
  const [provider, setProvider] = useState<VideoProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [requestingRender, setRequestingRender] = useState(false);
  const [generatingScript, setGeneratingScript] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pronunciationText, setPronunciationText] = useState("");
  const [assets, setAssets] = useState<VideoAsset[]>([]);
  const [uploading, setUploading] = useState(false);
  const [versions, setVersions] = useState<VideoVersion[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [restoringVersionId, setRestoringVersionId] = useState("");
  const [presentationAssetId, setPresentationAssetId] = useState("");
  const [secondsPerSlide, setSecondsPerSlide] = useState(5);
  const [importingPresentation, setImportingPresentation] = useState(false);
  const [highlightSourceId, setHighlightSourceId] = useState("");
  const [highlightDraft, setHighlightDraft] = useState("0,5,Opening highlight\n5,12,Second highlight");
  const [transcriptDraft, setTranscriptDraft] = useState("0,8,Welcome to our important product launch today\n10,18,Here is the exclusive offer for limited buyers\n22,28,Key result and summary for viewers");
  const [requestingReelPack, setRequestingReelPack] = useState(false);
  const [reelPackProgress, setReelPackProgress] = useState<ReturnType<typeof summarizeReelPackProgress> | null>(null);
  const versionRequestId = useRef(0);
  const [undoStack, setUndoStack] = useState<Editor[]>([]);
  const [redoStack, setRedoStack] = useState<Editor[]>([]);
  const [brands, setBrands] = useState<WorkspaceBrand[]>([]);
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [generationJobs, setGenerationJobs] = useState<GenerationJob[]>([]);
  const [providerOptions, setProviderOptions] = useState<VideoProviderOption[]>([]);
  const [aiGeneration, setAiGeneration] = useState<VideoGenerationProviderStatus | null>(null);
  const [requestingGeneration, setRequestingGeneration] = useState(false);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [usageSummary, setUsageSummary] = useState<UsageSummary | null>(null);
  const [speechProbeMessage, setSpeechProbeMessage] = useState("");
  const [researchStatusMessage, setResearchStatusMessage] = useState("");
  const [deliveryPresets, setDeliveryPresets] = useState<VideoDeliveryPreset[]>(VIDEO_DELIVERY_PRESETS);
  const [selectedDeliveryPreset, setSelectedDeliveryPreset] = useState("");
  const [productName, setProductName] = useState("");
  const [productValue, setProductValue] = useState("");
  const [productCta, setProductCta] = useState("Shop now");
  const [productImageIds, setProductImageIds] = useState<string[]>([]);
  const [productSeconds, setProductSeconds] = useState(5);
  const [importSkipSummary, setImportSkipSummary] = useState("");
  const [splitAtByScene, setSplitAtByScene] = useState<Record<number, number>>({});
  const [preparingTextToVideo, setPreparingTextToVideo] = useState(false);
  const [sequenceImageIds, setSequenceImageIds] = useState<string[]>([]);
  const [sequenceSeconds, setSequenceSeconds] = useState(4);
  const [i2vImageIds, setI2vImageIds] = useState<string[]>([]);
  const [i2vPrompt, setI2vPrompt] = useState("");
  const [i2vNegative, setI2vNegative] = useState("");
  const [i2vMotion, setI2vMotion] = useState("");
  const [i2vCamera, setI2vCamera] = useState<string>("slow-push-in");
  const [i2vSubject, setI2vSubject] = useState<"off" | "balanced" | "strict">("balanced");
  const [i2vConsistency, setI2vConsistency] = useState<"off" | "balanced" | "strict">("balanced");
  const [i2vSeconds, setI2vSeconds] = useState(5);
  const [preparingI2v, setPreparingI2v] = useState(false);
  const [v2vSourceId, setV2vSourceId] = useState("");
  const [v2vPrompt, setV2vPrompt] = useState("");
  const [v2vStart, setV2vStart] = useState(0);
  const [v2vEnd, setV2vEnd] = useState<number | "">("");
  const [v2vDuration, setV2vDuration] = useState(10);
  const [v2vIncludeAudio, setV2vIncludeAudio] = useState(true);
  const [clipAssetIds, setClipAssetIds] = useState<string[]>([]);
  const [clipSeconds, setClipSeconds] = useState(5);
  const [clipNarration, setClipNarration] = useState("");
  const [enhanceSourceId, setEnhanceSourceId] = useState("");
  const [enhanceLongEdge, setEnhanceLongEdge] = useState(1280);
  const [enhanceDenoise, setEnhanceDenoise] = useState(true);
  const [enhanceFps, setEnhanceFps] = useState<number | "">("");
  const [enhancing, setEnhancing] = useState(false);
  const [modeGaps, setModeGaps] = useState<Array<{ modeId: string; name: string; limitation: string }>>([]);
  const [engineRegistry, setEngineRegistry] = useState<Array<{ domain: string; label: string; availability: string; knownLimitations?: string[] }>>([]);
  const [productionCategoryId, setProductionCategoryId] = useState<string>("custom-production");
  const [mutedTracks, setMutedTracks] = useState<TimelineTrackKind[]>([]);
  const [categoryScorecardSummary, setCategoryScorecardSummary] = useState("");
  const [qcSamples, setQcSamples] = useState<LayerCSampleRow[]>([]);
  const [qcLoading, setQcLoading] = useState(false);
  const [qcSelectedId, setQcSelectedId] = useState("");
  const [qcChecklist, setQcChecklist] = useState<Array<{ gateId: string; label: string; required: boolean; result: "pass" | "fail" | "not_evaluated" }>>([]);
  const [qcNotes, setQcNotes] = useState("");
  const [qcReviewer, setQcReviewer] = useState("");
  const [qcDecision, setQcDecision] = useState<"approve" | "reject" | "incomplete">("incomplete");
  const [qcSubmitting, setQcSubmitting] = useState(false);
  const [productionIdea, setProductionIdea] = useState("");
  const [planningProduction, setPlanningProduction] = useState(false);
  const [productionPlan, setProductionPlan] = useState<ProductionPlan | null>(null);
  const [librarySearch, setLibrarySearch] = useState("");
  const [libraryKind, setLibraryKind] = useState<"all" | "image" | "video" | "audio">("all");
  const [librarySort, setLibrarySort] = useState<"created_desc" | "created_asc" | "name_asc" | "name_desc" | "size_desc" | "size_asc">("created_desc");
  const [previewAssetId, setPreviewAssetId] = useState("");
  const [analyzingMedia, setAnalyzingMedia] = useState(false);
  const [enhancingPrompt, setEnhancingPrompt] = useState(false);
  const [preferLocalPromptProvider, setPreferLocalPromptProvider] = useState(false);
  const [activePromptDraft, setActivePromptDraft] = useState<PromptVersionRecord | null>(null);
  const [studioNav, setStudioNav] = useState<StudioNav>("modes");
  const [createHubMode, setCreateHubMode] = useState<CreateHubMode>("text");
  const [libraryTab, setLibraryTab] = useState<LibraryTab>(VIDEO_PRODUCT_FOCUS ? "images" : "avatars");
  const [selectedAvatarId, setSelectedAvatarId] = useState("");
  const [selectedVoicePresetId, setSelectedVoicePresetId] = useState("");
  const [studioModality, setStudioModality] = useState<StudioModality>("video");
  const [toolsChatMode, setToolsChatMode] = useState<ToolsChatMode>("tools");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("storyboard");
  const [isPlaying, setIsPlaying] = useState(false);
  const [templateCategoryId, setTemplateCategoryId] = useState<StudioTemplateCategoryId>("marketing");
  const [chatPrompt, setChatPrompt] = useState("");
  const [chatLog, setChatLog] = useState<DirectorChatMessage[]>([openingDirectorMessage()]);
  const [directorSlots, setDirectorSlots] = useState<DirectorChatSlots>(emptyDirectorSlots());
  const [directorPhase, setDirectorPhase] = useState<DirectorChatPhase>("idle");
  const [directorAwaiting, setDirectorAwaiting] = useState<DirectorSlotKey | null>("topic");
  const [directorGenerating, setDirectorGenerating] = useState(false);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const [playheadSeconds, setPlayheadSeconds] = useState(0);
  const [musicWaveform, setMusicWaveform] = useState<WaveformPeaks | null>(null);
  const compositionVideoRef = useRef<HTMLVideoElement | null>(null);
  const playRafRef = useRef<number | null>(null);
  const playLastTsRef = useRef<number>(0);
  const [waveformHonesty, setWaveformHonesty] = useState("");
  const [expandedLibraryGroups, setExpandedLibraryGroups] = useState<Record<string, boolean>>({});
  const [dragSceneIndex, setDragSceneIndex] = useState<number | null>(null);
  const [dragSceneOverIndex, setDragSceneOverIndex] = useState<number | null>(null);
  const [mediaDropActive, setMediaDropActive] = useState(false);
  const [autosaveState, setAutosaveState] = useState<"idle" | "pending" | "saved" | "error">("idle");
  const [lastAutosaveAt, setLastAutosaveAt] = useState<string>("");
  const autosaveSkipRef = useRef(true);
  const saveEpochRef = useRef(0);
  const baselineUpdatedAtRef = useRef<string>("");
  const exportPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaDropDepthRef = useRef(0);
  const mediaFileInputRef = useRef<HTMLInputElement | null>(null);
  const musicFileInputRef = useRef<HTMLInputElement | null>(null);
  const createImageInputRef = useRef<HTMLInputElement | null>(null);
  const createVideoInputRef = useRef<HTMLInputElement | null>(null);
  const editorScenesRef = useRef(editor.scenes);
  editorScenesRef.current = editor.scenes;
  const dragSceneFromRef = useRef<number | null>(null);
  const dragSceneOverRef = useRef<number | null>(null);
  const scenePointerDragRef = useRef<{
    fromIndex: number;
    pointerId: number;
    startY: number;
    onMove?: (event: PointerEvent) => void;
    onUp?: (event: PointerEvent) => void;
  } | null>(null);

  const MEDIA_LIBRARY_ACCEPT = "image/jpeg,image/png,image/webp,image/*,video/mp4,video/webm,video/*,audio/mpeg,audio/wav,audio/ogg,audio/flac,audio/mp4,audio/x-m4a,audio/aac,audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.mp4,.webm,.png,.jpg,.jpeg,.webp";

  useEffect(() => {
    if (!VIDEO_PRODUCT_FOCUS) return;
    if (!(VIDEO_FOCUS_STUDIO_NAV as readonly string[]).includes(studioNav)) {
      setStudioNav("modes");
      setToolsChatMode("tools");
    }
    if (createHubMode === "more") setCreateHubMode("text");
    if (libraryTab === "avatars") setLibraryTab("images");
    if (studioModality !== "video") setStudioModality("video");
  }, [studioNav, createHubMode, libraryTab, studioModality]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetch(projectsEndpoint, { cache: "no-store" }).then(readJson),
      fetch(`${base}/video-provider/status`, { cache: "no-store" }).then(readJson),
      fetch(`${base}/assets`, { cache: "no-store" }).then(readJson),
      fetch(`${base}/brands`, { cache: "no-store" }).then(readJson).catch(() => ({ brands: [] })),
      fetch(`${base}/video-usage`, { cache: "no-store" }).then(readJson).catch(() => null),
    ]).then(([projectResult, providerResult, assetResult, brandResult, usageResult]) => {
      if (!active) return;
      setProjects(((projectResult.projects as VideoProject[]) || []).map((project) => ({
        ...project,
        renderJobs: project.renderJobs ?? [],
      })));
      setProvider(providerResult.provider as VideoProviderStatus);
      if (providerResult.aiGeneration) setAiGeneration(providerResult.aiGeneration as VideoGenerationProviderStatus);
      if (Array.isArray(providerResult.providerOptions)) setProviderOptions(providerResult.providerOptions as VideoProviderOption[]);
      if (providerResult.speechProbe) setSpeechProbeMessage((providerResult.speechProbe as MediaProviderStatus).message);
      if (providerResult.research) setResearchStatusMessage((providerResult.research as MediaProviderStatus).message);
      if (Array.isArray(providerResult.deliveryPresets)) setDeliveryPresets(providerResult.deliveryPresets as VideoDeliveryPreset[]);
      void fetch(`${base}/video-ai/status`, { cache: "no-store" }).then(readJson).then((status) => {
        if (Array.isArray(status.openLimitations)) setModeGaps(status.openLimitations as Array<{ modeId: string; name: string; limitation: string }>);
        const registry = status.engineCapabilityRegistry as { engines?: Array<{ domain: string; label: string; availability: string; knownLimitations?: string[] }> } | undefined;
        if (Array.isArray(registry?.engines)) setEngineRegistry(registry.engines);
      }).catch(() => undefined);
      setAssets(assetResult.assets as VideoAsset[]);
      setBrands((brandResult.brands as WorkspaceBrand[]) ?? []);
      if (usageResult) {
        setUsageSummary(usageResult.summary as UsageSummary);
        const providers = usageResult.providers as { speechProbe?: { message?: string }; aiGeneration?: VideoGenerationProviderStatus };
        setSpeechProbeMessage(providers.speechProbe?.message ?? "");
        if (providers.aiGeneration) setAiGeneration(providers.aiGeneration);
      }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Video workspace could not be loaded.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [base, projectsEndpoint]);

  const hasActiveRender = projects.some((project) => (project.renderJobs ?? []).some((job) => ["QUEUED", "RUNNING", "RETRY_WAIT"].includes(job.status)));
  const videoModes = getVideoModeCapabilities(Boolean(provider?.configured));
  const selectedVideoMode = videoModes.find((mode) => mode.id === editor.creationMode);
  const productionCostEstimate = productionPlan ? estimatePrunaStoryboardCost({
    shotCount: productionPlan.storyboard.length,
    videoSeconds: productionPlan.storyboard.reduce((total, shot) => total + shot.estimatedSeconds, 0),
  }) : null;
  const sceneTimeline = getVideoTimeline(editor.scenes, editor.durationSeconds);
  const multiTrack = useMemo(() => buildMultiTrackTimeline({
    scenes: editor.scenes,
    musicAssetId: editor.musicSettings.choice.startsWith("asset:") ? editor.musicSettings.choice.slice("asset:".length) : undefined,
    logoAssetId: editor.brandingSettings.logoReference || undefined,
    mutedTracks,
    musicVolume: editor.musicSettings.volume,
    timelineSettings: editor.presenterSettings.timelineSettings || emptyTimelineSettings(),
  }), [editor.scenes, editor.musicSettings.choice, editor.musicSettings.volume, editor.brandingSettings.logoReference, editor.presenterSettings.timelineSettings, mutedTracks]);
  const exportAssets = useMemo(
    () => assets.filter((asset) => asset.category === "EXPORT" && (asset.videoProjectId === null || asset.videoProjectId === editor.id)),
    [assets, editor.id],
  );
  const latestExport = exportAssets[0] ?? null;
  const pptxAssets = assets.filter((asset) => asset.mimeType.includes("presentationml.presentation"));
  const longVideoAssets = assets.filter((asset) => asset.mimeType.startsWith("video/"));
  const qualityReport = useMemo(() => runProjectQualityCheck(editor, {
    knownAssetIds: new Set(assets.map((asset) => asset.id)),
    providerSupports4k: Boolean(provider?.capabilities?.resolutions.includes("4K")),
  }), [editor, assets, provider]);
  const renderBlockedReason = !editor.scenes.every((scene) => scene.assetReference)
    ? "Every scene needs uploaded media before a conventional render."
    : selectedVideoMode?.localStatus === "Not implemented"
      ? "This mode is not ready for local assembly yet."
      : qualityReport.blockingErrors > 0
        ? qualityReport.summary
        : "";

  useEffect(() => {
    if (!editor.id || saving) {
      if (!editor.id) autosaveSkipRef.current = true;
      return;
    }
    if (autosaveSkipRef.current) {
      autosaveSkipRef.current = false;
      return;
    }
    const projectId = editor.id;
    const requestEpoch = saveEpochRef.current;
    const expectedUpdatedAt = baselineUpdatedAtRef.current || editor.updatedAt || "";
    let cancelled = false;
    const pendingTimer = window.setTimeout(() => {
      if (!cancelled) setAutosaveState("pending");
    }, 0);
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const pronunciation = pronunciationText.split("\n").filter((line) => line.trim()).map((line) => {
            const [term, ...guide] = line.split("=");
            return { term: term.trim(), pronunciation: guide.join("=").trim() };
          });
          const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(projectId)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...editor,
              expectedUpdatedAt: expectedUpdatedAt || undefined,
              voiceoverSettings: { ...editor.voiceoverSettings, pronunciation },
            }),
          }));
          if (cancelled) return;
          const saved = result.project as VideoProject;
          baselineUpdatedAtRef.current = saved.updatedAt;
          setProjects((current) => current.map((item) => item.id === saved.id ? saved : item));
          if (shouldApplySaveResult({
            requestEpoch,
            currentEpoch: saveEpochRef.current,
            requestProjectId: projectId,
            currentProjectId: editor.id,
          })) {
            setAutosaveState("saved");
            setLastAutosaveAt(new Date().toLocaleTimeString());
            void loadVersions(saved.id);
          } else {
            setAutosaveState("pending");
          }
        } catch (cause) {
          if (cancelled) return;
          const message = cause instanceof Error ? cause.message : "";
          setAutosaveState("error");
          if (isStaleProjectConflict(message)) {
            setError(message);
          }
        }
      })();
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(pendingTimer);
      window.clearTimeout(timer);
    };
    // loadVersions is stable enough for autosave side-effects; omit to avoid re-subscribe churn.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- autosave on editor snapshot only
  }, [editor, pronunciationText, projectsEndpoint, saving]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const recovered = readDraftFromStorage(window.localStorage, organizationId, workspaceId, editor.id || null);
    if (recovered && !editor.id) {
      setNotice(`Local draft recovery available from ${new Date(recovered.savedAt).toLocaleString()} (${recovered.title}). Continue editing or Save to persist on the server.`);
    }
    // One-shot recovery notice per mount for new drafts.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount recovery only
  }, [organizationId, workspaceId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const timer = window.setTimeout(() => {
      writeDraftToStorage(window.localStorage, buildRecoverableDraft({
        organizationId,
        workspaceId,
        projectId: editor.id || null,
        title: editor.title,
        payload: {
          scenes: editor.scenes,
          timelineSettings: editor.presenterSettings.timelineSettings || emptyTimelineSettings(),
          productionCategoryId: editor.presenterSettings.productionCategoryId,
          brief: editor.brief,
          script: editor.script,
        },
      }));
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [editor, organizationId, workspaceId]);

  useEffect(() => {
    if (!hasActiveRender) return;
    const timer = setInterval(() => {
      void fetch(projectsEndpoint, { cache: "no-store" }).then(readJson).then((result) => {
        const next = result.projects as VideoProject[];
        setProjects(next);
        setEditor((current) => {
          const saved = next.find((project) => project.id === current.id);
          return saved ? { ...current, renderJobs: saved.renderJobs ?? [] } : current;
        });
      }).catch(() => undefined);
      void fetch(`${base}/assets`, { cache: "no-store" }).then(readJson).then((result) => setAssets(result.assets as VideoAsset[])).catch(() => undefined);
    }, 2500);
    return () => clearInterval(timer);
  }, [base, hasActiveRender, projectsEndpoint]);

  function looksLikeAudioFile(file: File) {
    if (file.type.startsWith("audio/")) return true;
    return /\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(file.name);
  }

  function attachMusicBed(asset: Pick<VideoAsset, "id" | "originalName" | "mimeType">) {
    if (!asset.mimeType.startsWith("audio/")) {
      setError("Choose an audio file (mp3, wav, m4a, ogg, or flac) for the music bed.");
      return;
    }
    saveEpochRef.current += 1;
    setEditor((current) => ({
      ...current,
      musicSettings: { ...current.musicSettings, choice: `asset:${asset.id}` },
    }));
    setNotice(`Music “${friendlyMediaLabel(asset)}” attached to the timeline music bed. Save the project to keep it on export.`);
  }

  function clearMusicBed() {
    saveEpochRef.current += 1;
    setEditor((current) => ({
      ...current,
      musicSettings: { ...current.musicSettings, choice: "none" },
    }));
    setNotice("Music bed cleared.");
  }

  async function uploadAsset(file?: File, options?: { addToProductionKit?: boolean; attachAsMusic?: boolean }): Promise<VideoAsset | null> {
    if (!file) return null;
    const attachAsMusic = Boolean(options?.attachAsMusic || looksLikeAudioFile(file));
    setUploading(true); setError(""); setNotice("");
    try {
      const form = new FormData(); form.set("file", file);
      const result = await readJson(await fetch(`${base}/assets`, { method: "POST", body: form }));
      const asset = result.asset as VideoAsset;
      setAssets((current) => [asset, ...current]);
      if (options?.addToProductionKit && !attachAsMusic) {
        const kit = getProductionKit();
        if (!kit.selected.some((item) => item.assetId === asset.id)) {
          setProductionKit({
            ...kit,
            selected: [...kit.selected, {
              assetId: asset.id,
              role: inferDefaultRole(asset.mimeType, asset.originalName),
              sceneIndexes: [],
            }],
          });
        }
      }
      if (attachAsMusic && asset.mimeType.startsWith("audio/")) {
        attachMusicBed(asset);
      } else if (attachAsMusic && !asset.mimeType.startsWith("audio/")) {
        setError("That file uploaded, but it was not detected as audio. Use mp3, wav, m4a, ogg, or flac for music.");
        setNotice("Media uploaded to the shared workspace library.");
      } else {
        setNotice(options?.addToProductionKit
          ? "Media uploaded to the shared library and added to this production kit."
          : "Media uploaded to the shared workspace library. It is user-supplied media, not AI-generated.");
      }
      return asset;
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The media file could not be uploaded."); return null; }
    finally { setUploading(false); }
  }

  async function ingestLibraryFiles(fileList: FileList | File[] | null | undefined) {
    const files = fileList ? Array.from(fileList).filter(Boolean) : [];
    if (!files.length) return;
    for (const file of files.slice(0, 8)) {
      await uploadAsset(file, {
        attachAsMusic: looksLikeAudioFile(file),
        addToProductionKit: file.type.startsWith("image/") || file.type.startsWith("video/") || /\.(png|jpe?g|webp|mp4|webm)$/i.test(file.name),
      });
    }
  }

  async function uploadCreateImages(fileList: FileList | File[] | null | undefined) {
    const files = fileList ? Array.from(fileList).filter((file) => file.type.startsWith("image/")) : [];
    for (const file of files.slice(0, Math.max(0, 8 - i2vImageIds.length))) {
      const asset = await uploadAsset(file, { addToProductionKit: true });
      if (asset) setI2vImageIds((current) => current.includes(asset.id) ? current : [...current, asset.id].slice(0, 8));
    }
  }

  async function uploadCreateVideo(fileList: FileList | File[] | null | undefined) {
    const file = fileList ? Array.from(fileList).find((item) => item.type.startsWith("video/")) : undefined;
    if (!file) return;
    const asset = await uploadAsset(file, { addToProductionKit: true });
    if (asset) setV2vSourceId(asset.id);
  }

  function onMediaLibraryDragEnter(event: DragEvent<HTMLElement>) {
    if (![...event.dataTransfer.types].includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    mediaDropDepthRef.current += 1;
    setMediaDropActive(true);
  }

  function onMediaLibraryDragLeave(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    mediaDropDepthRef.current = Math.max(0, mediaDropDepthRef.current - 1);
    if (mediaDropDepthRef.current === 0) setMediaDropActive(false);
  }

  function onMediaLibraryDragOver(event: DragEvent<HTMLElement>) {
    if (![...event.dataTransfer.types].includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
  }

  function onMediaLibraryDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    event.stopPropagation();
    mediaDropDepthRef.current = 0;
    setMediaDropActive(false);
    void ingestLibraryFiles(event.dataTransfer.files);
  }

  async function loadVersions(projectId: string) {
    const requestId = ++versionRequestId.current;
    setVersionsLoading(true);
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(projectId)}/versions`, { cache: "no-store" }));
      if (requestId === versionRequestId.current) setVersions(result.versions as VideoVersion[]);
    } catch (cause) {
      if (requestId === versionRequestId.current) setError(cause instanceof Error ? cause.message : "Version history could not be loaded.");
    } finally {
      if (requestId === versionRequestId.current) setVersionsLoading(false);
    }
  }

  function update<K extends keyof VideoProjectInput>(key: K, value: VideoProjectInput[K]) {
    saveEpochRef.current += 1;
    setEditor((current) => ({ ...current, [key]: value }));
  }
  function updateScene(index: number, value: Partial<VideoScene>) {
    saveEpochRef.current += 1;
    setEditor((current) => ({ ...current, scenes: current.scenes.map((scene, position) => position === index ? { ...scene, ...value } : scene) }));
  }
  function clearSceneDragState() {
    detachScenePointerWindowListeners();
    dragSceneFromRef.current = null;
    dragSceneOverRef.current = null;
    scenePointerDragRef.current = null;
    setDragSceneIndex(null);
    setDragSceneOverIndex(null);
  }

  function moveScene(index: number, delta: -1 | 1) {
    try {
      const scenes = moveVideoScene(editorScenesRef.current, index, delta);
      if (scenes === editorScenesRef.current) return;
      commitScenes(scenes);
      setError("");
      setNotice(`Moved scene ${index + 1} ${delta < 0 ? "up" : "down"}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The scene could not be moved.");
    }
  }

  function reorderSceneByDrag(fromIndex: number, toIndex: number) {
    try {
      if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex) || fromIndex === toIndex) {
        clearSceneDragState();
        return;
      }
      commitScenes(reorderVideoScene(editorScenesRef.current, fromIndex, toIndex));
      setError("");
      setNotice(`Moved scene ${fromIndex + 1} → position ${toIndex + 1}. Order is in the project storyboard.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The scene could not be moved.");
    } finally {
      clearSceneDragState();
    }
  }

  function setSceneDropTarget(index: number | null) {
    dragSceneOverRef.current = index;
    setDragSceneOverIndex(index);
  }

  function detachScenePointerWindowListeners() {
    const drag = scenePointerDragRef.current;
    if (!drag) return;
    if (drag.onMove) window.removeEventListener("pointermove", drag.onMove);
    if (drag.onUp) {
      window.removeEventListener("pointerup", drag.onUp);
      window.removeEventListener("pointercancel", drag.onUp);
    }
  }

  function onSceneHandlePointerDown(event: ReactPointerEvent<HTMLElement>, index: number) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    detachScenePointerWindowListeners();

    const onMove = (moveEvent: PointerEvent) => {
      const active = scenePointerDragRef.current;
      if (!active || active.pointerId !== moveEvent.pointerId) return;
      moveEvent.preventDefault();
      const under = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
      const card = under?.closest?.("[data-scene-index]") as HTMLElement | null;
      if (!card) return;
      const overIndex = Number(card.dataset.sceneIndex);
      if (!Number.isInteger(overIndex) || overIndex === active.fromIndex) return;
      if (dragSceneOverRef.current !== overIndex) setSceneDropTarget(overIndex);
    };

    const onUp = (upEvent: PointerEvent) => {
      const active = scenePointerDragRef.current;
      if (!active || active.pointerId !== upEvent.pointerId) return;
      upEvent.preventDefault();
      const fromIndex = active.fromIndex;
      const toIndex = dragSceneOverRef.current;
      if (active.onMove) window.removeEventListener("pointermove", active.onMove);
      if (active.onUp) {
        window.removeEventListener("pointerup", active.onUp);
        window.removeEventListener("pointercancel", active.onUp);
      }
      active.onMove = undefined;
      active.onUp = undefined;
      if (toIndex === null || toIndex === fromIndex) {
        clearSceneDragState();
        return;
      }
      reorderSceneByDrag(fromIndex, toIndex);
    };

    scenePointerDragRef.current = {
      fromIndex: index,
      pointerId: event.pointerId,
      startY: event.clientY,
      onMove,
      onUp,
    };
    dragSceneFromRef.current = index;
    setSceneDropTarget(index);
    setDragSceneIndex(index);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  function onSceneCardDragStart(event: DragEvent<HTMLElement>, index: number) {
    if ([...event.dataTransfer.types].includes("Files")) {
      event.preventDefault();
      return;
    }
    dragSceneFromRef.current = index;
    setDragSceneIndex(index);
    event.dataTransfer.setData("text/plain", `vs-scene:${index}`);
    event.dataTransfer.effectAllowed = "move";
  }

  function onSceneCardDragOver(event: DragEvent<HTMLElement>, index: number) {
    const types = [...event.dataTransfer.types];
    if (types.includes("Files")) return;
    if (dragSceneFromRef.current === null && !types.includes("text/plain")) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    if (dragSceneOverRef.current !== index) setSceneDropTarget(index);
  }

  function onSceneCardDrop(event: DragEvent<HTMLElement>, index: number) {
    const types = [...event.dataTransfer.types];
    if (types.includes("Files")) return;
    event.preventDefault();
    event.stopPropagation();
    const raw = event.dataTransfer.getData("text/plain");
    const matched = /^vs-scene:(\d+)$/.exec(raw || "");
    const fromIndex = matched ? Number(matched[1]) : dragSceneFromRef.current;
    if (fromIndex === null || !Number.isInteger(fromIndex)) {
      clearSceneDragState();
      return;
    }
    reorderSceneByDrag(fromIndex, index);
  }
  function duplicateScene(index: number) {
    try { commitScenes(duplicateVideoScene(editor.scenes, index)); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The scene could not be duplicated."); }
  }
  function deleteScene(index: number) {
    rippleDeleteScene(index);
  }
  function commitScenes(scenes: VideoScene[]) {
    setUndoStack((stack) => [...stack.slice(-39), editor]);
    setRedoStack([]);
    saveEpochRef.current += 1;
    update("scenes", scenes);
  }
  function undoEdit() {
    setUndoStack((stack) => {
      const previous = stack[stack.length - 1];
      if (!previous) return stack;
      setRedoStack((redo) => [...redo, editor]);
      setEditor(previous);
      return stack.slice(0, -1);
    });
  }
  function redoEdit() {
    setRedoStack((stack) => {
      const next = stack[stack.length - 1];
      if (!next) return stack;
      setUndoStack((undo) => [...undo, editor]);
      setEditor(next);
      return stack.slice(0, -1);
    });
  }
  function splitScene(index: number) {
    try {
      const at = splitAtByScene[index] ?? Math.floor((editor.scenes[index]?.durationSeconds ?? 2) / 2);
      commitScenes(splitVideoScene(editor.scenes, index, at));
      setError("");
      setNotice(`Scene ${index + 1} split at ${at}s.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The scene could not be split."); }
  }
  function mergeScene(index: number) {
    try {
      commitScenes(mergeAdjacentVideoScenes(editor.scenes, index));
      setError("");
      setNotice(`Scenes ${index + 1} and ${index + 2} merged.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The scenes could not be merged."); }
  }
  function rippleDeleteScene(index: number) {
    try {
      commitScenes(rippleDeleteVideoScene(editor.scenes, index));
      setError("");
      setNotice(`Scene ${index + 1} ripple-deleted.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The scene could not be deleted."); }
  }
  function applySceneTrim(index: number) {
    try {
      const scene = editor.scenes[index];
      if (!scene) return;
      commitScenes(trimVideoScene(editor.scenes, index, {
        sourceStartSeconds: scene.sourceStartSeconds,
        sourceEndSeconds: scene.sourceEndSeconds,
      }));
      setError("");
      setNotice(`Scene ${index + 1} trim applied from source in/out.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The scene could not be trimmed."); }
  }
  function toggleTrackMute(track: TimelineTrackKind) {
    const next = toggleTimelineTrackMute(multiTrack, track);
    setMutedTracks(next.mutedTracks);
    const timelineSettings = applyMixerToTimelineSettings(editor.presenterSettings.timelineSettings, {
      mutedTracks: next.mutedTracks,
    });
    setEditor((current) => ({
      ...current,
      musicSettings: {
        ...current.musicSettings,
        volume: timelineSettings.mutedTracks.includes("music") ? 0 : (timelineSettings.trackVolumes.music || current.musicSettings.volume),
      },
      voiceoverSettings: {
        ...current.voiceoverSettings,
        volume: timelineSettings.trackVolumes.voiceover,
        enabled: timelineSettings.mutedTracks.includes("voiceover") ? false : current.voiceoverSettings.enabled,
      },
      subtitleSettings: {
        ...current.subtitleSettings,
        enabled: timelineSettings.captionsFollowMute && timelineSettings.mutedTracks.includes("caption")
          ? false
          : current.subtitleSettings.enabled,
      },
      presenterSettings: {
        ...current.presenterSettings,
        timelineSettings,
      },
    }));
  }

  function patchTimelineSettings(patch: Partial<TimelineSettings>) {
    const timelineSettings = applyMixerToTimelineSettings(editor.presenterSettings.timelineSettings, patch);
    setMutedTracks(timelineSettings.mutedTracks);
    if (patch.zoom !== undefined) setTimelineZoom(timelineSettings.zoom);
    setEditor((current) => ({
      ...current,
      musicSettings: { ...current.musicSettings, volume: timelineSettings.trackVolumes.music },
      presenterSettings: { ...current.presenterSettings, timelineSettings },
    }));
  }

  function seekTimeline(seconds: number) {
    const next = clampPlayheadSeconds(seconds, multiTrack.totalSeconds);
    setPlayheadSeconds(next);
    const exportVideo = exportPreviewRef.current;
    if (previewMode === "export" && exportVideo && Number.isFinite(exportVideo.duration) && exportVideo.duration > 0) {
      exportVideo.currentTime = Math.min(exportVideo.duration, Math.max(0, next));
    }
    const compositionVideo = compositionVideoRef.current;
    if (compositionVideo && Number.isFinite(compositionVideo.duration) && compositionVideo.duration > 0) {
      const { starts } = previewSceneStarts(editor.scenes);
      const sceneIndex = sceneIndexAtPlayhead(editor.scenes, next);
      const scene = editor.scenes[sceneIndex];
      const start = starts[sceneIndex] || 0;
      if (scene) {
        const local = Math.max(0, next - start) + (scene.sourceStartSeconds || 0);
        compositionVideo.currentTime = Math.min(compositionVideo.duration, local);
      }
    }
  }

  function stopPlayback() {
    setIsPlaying(false);
    if (playRafRef.current !== null) {
      cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
    }
    playLastTsRef.current = 0;
    const compositionVideo = compositionVideoRef.current;
    if (compositionVideo && !compositionVideo.paused) compositionVideo.pause();
    const exportVideo = exportPreviewRef.current;
    if (exportVideo && !exportVideo.paused) exportVideo.pause();
  }

  function togglePlayback() {
    if (isPlaying) {
      stopPlayback();
      return;
    }
    if (multiTrack.totalSeconds <= 0) return;
    setIsPlaying(true);
    playLastTsRef.current = 0;
    const tick = (ts: number) => {
      if (!playLastTsRef.current) playLastTsRef.current = ts;
      const delta = Math.min(0.1, (ts - playLastTsRef.current) / 1000);
      playLastTsRef.current = ts;
      setPlayheadSeconds((current) => {
        const next = current + delta;
        if (next >= multiTrack.totalSeconds) {
          stopPlayback();
          return clampPlayheadSeconds(multiTrack.totalSeconds, multiTrack.totalSeconds);
        }
        const { starts } = previewSceneStarts(editor.scenes);
        const sceneIndex = sceneIndexAtPlayhead(editor.scenes, next);
        const scene = editor.scenes[sceneIndex];
        const start = starts[sceneIndex] || 0;
        const compositionVideo = compositionVideoRef.current;
        if (compositionVideo && scene) {
          const local = Math.max(0, next - start) + (scene.sourceStartSeconds || 0);
          if (Math.abs(compositionVideo.currentTime - local) > 0.35) {
            compositionVideo.currentTime = Math.min(compositionVideo.duration || local, local);
          }
          if (compositionVideo.paused) void compositionVideo.play().catch(() => undefined);
        }
        const exportVideo = exportPreviewRef.current;
        if (previewMode === "export" && exportVideo) {
          if (Math.abs(exportVideo.currentTime - next) > 0.35) exportVideo.currentTime = next;
          if (exportVideo.paused) void exportVideo.play().catch(() => undefined);
        }
        return clampPlayheadSeconds(next, multiTrack.totalSeconds);
      });
      playRafRef.current = requestAnimationFrame(tick);
    };
    playRafRef.current = requestAnimationFrame(tick);
  }

  const musicAssetId = editor.musicSettings.choice.startsWith("asset:")
    ? editor.musicSettings.choice.slice("asset:".length)
    : "";
  const timelineSettingsLive = editor.presenterSettings.timelineSettings || emptyTimelineSettings();
  const overlayAtPlayhead = previewOverlayAtTime({
    timeSeconds: playheadSeconds,
    timelineSettings: timelineSettingsLive,
  });
  const productionReadiness = useMemo(() => describeConventionalProductionReadiness({
    scenes: editor.scenes,
    hasMusic: editor.musicSettings.choice.startsWith("asset:"),
    hasLogo: Boolean(editor.brandingSettings.logoReference),
  }), [editor.scenes, editor.musicSettings.choice, editor.brandingSettings.logoReference]);

  useEffect(() => {
    let active = true;
    if (!musicAssetId) {
      setMusicWaveform(null);
      setWaveformHonesty("");
      return () => { active = false; };
    }
    void fetch(`${base}/assets/${encodeURIComponent(musicAssetId)}/waveform?buckets=160`, { cache: "no-store" })
      .then(readJson)
      .then((result) => {
        if (!active) return;
        setMusicWaveform(result.waveform as WaveformPeaks);
        setWaveformHonesty(String(result.honesty || (result.waveform as WaveformPeaks)?.honesty || ""));
      })
      .catch(() => {
        if (!active) return;
        const fallback = syntheticWaveformPeaks({
          durationSeconds: Math.max(1, multiTrack.totalSeconds),
          assetId: musicAssetId,
          buckets: 96,
        });
        setMusicWaveform(fallback);
        setWaveformHonesty(fallback.honesty);
      });
    return () => { active = false; };
  }, [base, musicAssetId, multiTrack.totalSeconds]);

  useEffect(() => {
    const zoom = editor.presenterSettings.timelineSettings?.zoom;
    if (typeof zoom === "number" && Number.isFinite(zoom) && zoom !== timelineZoom) {
      setTimelineZoom(zoom);
    }
    // Restore zoom once when timeline settings change from load/edit — not on every local zoom drag.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-way restore from persisted settings
  }, [editor.presenterSettings.timelineSettings?.zoom]);
  function runCategoryScorecardPreview() {
    const scorecard = evaluateCategoryScorecard({
      categoryId: productionCategoryId,
      probe: {},
    });
    setCategoryScorecardSummary(`${scorecard.categoryName}: ${scorecard.requiredPassed}/${scorecard.requiredTotal} required gates evidenced — ${scorecard.status.replaceAll("_", " ")}. ${scorecard.honesty}`);
  }
  function applyBrand() {
    const brand = brands.find((item) => item.id === selectedBrandId);
    if (!brand) { setError("Choose a workspace brand first."); return; }
    try {
      const next = applyWorkspaceBrandKit(editor, brand);
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({ ...current, ...next }));
      setNotice(`Brand kit "${brand.name}" applied to branding and voice style. Logo still comes from the media library.`);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Brand kit could not be applied."); }
  }
  async function loadGenerationJobs(projectId: string) {
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(projectId)}/generation-jobs`, { cache: "no-store" }));
      setGenerationJobs(result.jobs as GenerationJob[]);
      if (result.aiGeneration) setAiGeneration(result.aiGeneration as VideoGenerationProviderStatus);
      if (Array.isArray(result.providerOptions)) setProviderOptions(result.providerOptions as VideoProviderOption[]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "AI generation jobs could not be loaded.");
    }
  }
  async function requestAiGeneration(options?: { sceneIndex?: number }) {
    if (!editor.id) { setError("Save the project before requesting AI generation."); return; }
    setRequestingGeneration(true); setError(""); setNotice("");
    try {
      const scene = options?.sceneIndex !== undefined ? editor.scenes[options.sceneIndex] : null;
      const selectedProvider = scene?.providerId ? providerOptions.find((candidate) => candidate.id === scene.providerId) : null;
      const capabilities = selectedProvider?.capabilities || aiGeneration?.capabilities;
      const providerMax = selectedProvider?.id === "pruna-p-video" || selectedProvider?.id === "fal-kling-v3-4k" ? 15 : typeof capabilities?.maxDurationSeconds === "number"
        ? capabilities.maxDurationSeconds
        : 5;
      const durationSeconds = clampGenerationDurationSeconds(
        Math.max(selectedProvider?.id === "fal-kling-v3-4k" ? 3 : 1, scene?.durationSeconds ?? editor.scenes[0]?.durationSeconds ?? 5),
        providerMax,
      );
      const exportResolution = coerceExportResolutionForProvider(
        editor.exportResolution,
        aiGeneration?.capabilities?.resolutions,
      );
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(editor.id)}/generation-jobs`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "idempotency-key": `gen-${editor.id}-${options?.sceneIndex ?? "all"}-${Date.now()}` },
        body: JSON.stringify({
          mode: editor.creationMode === "image-to-video" ? "IMAGE_TO_VIDEO"
            : editor.creationMode === "video-to-video" || editor.creationMode === "video-enhancement" ? "VIDEO_TO_VIDEO"
              : editor.creationMode === "clip-to-video" ? "CLIP_TO_VIDEO"
                : editor.creationMode === "text-to-video" ? "TEXT_TO_VIDEO"
                  : editor.creationMode,
          prompt: scene?.generationPrompt?.trim()
            || (editor.creationMode === "image-to-video" && i2vPrompt.trim()
            ? composeImageToVideoGenerationPrompt({
                prompt: i2vPrompt,
                negativePrompt: i2vNegative,
                motionDescription: i2vMotion,
                cameraMovement: i2vCamera,
                subjectPreservation: i2vSubject,
                visualConsistency: i2vConsistency,
              })
            : editor.brief || editor.script || editor.title || i2vPrompt || v2vPrompt),
          sourceAssetIds: (scene?.assetReference
            ? [scene.assetReference]
            : (i2vImageIds.length ? i2vImageIds : editor.scenes.map((item) => item.assetReference).filter(Boolean))).slice(0, 12),
          aspectRatio: editor.aspectRatio,
          exportResolution: selectedProvider?.id === "fal-kling-v3-4k" ? "4K" : selectedProvider?.id === "pruna-p-video" ? (providerOptions.find((option) => option.id === "pruna-p-video")?.capabilities?.resolutions?.[0] || "HD") : coerceExportResolutionForProvider(editor.exportResolution, capabilities?.resolutions),
          durationSeconds,
          sceneIndex: options?.sceneIndex ?? null,
          language: editor.language,
          providerId: scene?.providerId || null,
        }),
      }));
      const job = result.job as GenerationJob;
      setGenerationJobs((current) => [job, ...current]);
      if (result.aiGeneration) setAiGeneration(result.aiGeneration as VideoGenerationProviderStatus);
      if (Array.isArray(result.providerOptions)) setProviderOptions(result.providerOptions as VideoProviderOption[]);
      setNotice(job.status === "WAITING_FOR_PROVIDER"
        ? "AI generation request recorded. It is waiting for an approved provider — no fake media was produced."
        : "AI generation job queued.");
      const usage = await readJson(await fetch(`${base}/video-usage`, { cache: "no-store" }));
      setUsageSummary(usage.summary as UsageSummary);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "AI generation could not be requested."); }
    finally { setRequestingGeneration(false); }
  }
  async function changeGenerationJob(job: GenerationJob, action: "retry" | "cancel") {
    if (!editor.id) return;
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(editor.id)}/generation-jobs/${encodeURIComponent(job.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
      }));
      const updated = result.job as GenerationJob;
      setGenerationJobs((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(action === "cancel" ? "Generation cancellation recorded." : "Generation job retried.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Generation job could not be updated."); }
  }
  function startNew() {
    versionRequestId.current += 1;
    autosaveSkipRef.current = true;
    setAutosaveState("idle");
    setLastAutosaveAt("");
    setVersions([]);
    setEditor({ ...blankEditor, scenes: [blankScene()], researchClaims: [], reelCollection: emptyReelCollection() });
    setProductionCategoryId("custom-production");
    setReelPackProgress(null);
    setActivePromptDraft(null);
    setProductionPlan(null);
    setPronunciationText(""); setError(""); setNotice("");
  }
  function edit(project: VideoProject) {
    autosaveSkipRef.current = true;
    setAutosaveState("idle");
    baselineUpdatedAtRef.current = project.updatedAt;
    saveEpochRef.current += 1;
    setVersions([]);
    setEditor({
      ...project,
      updatedAt: project.updatedAt,
      researchClaims: (project.researchClaims ?? []).map((claim) => ({
        ...claim,
        sceneIndexes: claim.sceneIndexes ?? [],
        origin: claim.origin ?? "manual",
      })),
      reelCollection: project.reelCollection ?? emptyReelCollection(),
      scenes: project.scenes.map((scene) => normalizeScene(scene)),
      renderJobs: project.renderJobs ?? [],
      presenterSettings: {
        ...project.presenterSettings,
        productionCategoryId: project.presenterSettings?.productionCategoryId || "custom-production",
        referencePacks: project.presenterSettings?.referencePacks || emptyReferencePacks(),
        categoryPanelSettings: project.presenterSettings?.categoryPanelSettings || { ...EMPTY_CATEGORY_PANEL_SETTINGS },
        timelineSettings: project.presenterSettings?.timelineSettings || emptyTimelineSettings(),
        productionKit: project.presenterSettings?.productionKit || blankEditor.presenterSettings.productionKit,
      },
    });
    setProductionCategoryId(project.presenterSettings?.productionCategoryId || "custom-production");
    setMutedTracks(project.presenterSettings?.timelineSettings?.mutedTracks || []);
    setTimelineZoom(project.presenterSettings?.timelineSettings?.zoom || 1);
    setPlayheadSeconds(0);
    const kit = project.presenterSettings?.productionKit;
    const activeId = kit?.activePromptVersionId;
    const restoredDraft = (kit?.promptVersions || []).find((version) => version.id === activeId)
      || (kit?.promptVersions || []).slice(-1)[0]
      || null;
    setActivePromptDraft(restoredDraft);
    setProductionPlan(null);
    setPronunciationText(project.voiceoverSettings.pronunciation.map((item) => `${item.term}=${item.pronunciation}`).join("\n"));
    setHighlightSourceId(project.reelCollection?.sourceAssetId || "");
    setError(""); setNotice("");
    void loadVersions(project.id);
    void loadGenerationJobs(project.id);
    refreshReelPackFrom(project.reelCollection ?? emptyReelCollection(), project.renderJobs ?? []);
  }

  function updateClaim(index: number, value: Partial<ResearchClaim>) {
    update("researchClaims", editor.researchClaims.map((claim, position) => position === index ? { ...claim, ...value } : claim));
  }

  function refreshReelPackFrom(collection: VideoReelCollection, jobs: VideoJob[] = []) {
    setReelPackProgress(summarizeReelPackProgress(collection.reels, jobs.map((job) => ({
      id: job.id, reelId: job.reelId ?? null, status: job.status, progress: job.progress, outputAssetId: job.outputAssetId, errorMessage: job.errorMessage,
    }))));
  }

  async function save(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault(); setSaving(true); setError(""); setNotice("");
    const requestEpoch = saveEpochRef.current;
    const requestProjectId = editor.id;
    try {
      if (!editor.title.trim()) {
        setStudioNav("modes");
        throw new Error("Add a video title before saving.");
      }
      const briefForSave = editor.brief.trim() || (editor.script.trim() ? editor.script.trim().slice(0, 500) : "");
      if (!briefForSave) {
        setStudioNav("modes");
        throw new Error("Add a creative brief or script on Create before saving.");
      }
      const pronunciation = pronunciationText.split("\n").filter((line) => line.trim()).map((line) => {
        const [term, ...guide] = line.split("=");
        return { term: term.trim(), pronunciation: guide.join("=").trim() };
      });
      const result = await readJson(await fetch(editor.id ? `${projectsEndpoint}/${encodeURIComponent(editor.id)}` : projectsEndpoint, {
        method: editor.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...editor,
          brief: briefForSave,
          expectedUpdatedAt: editor.id ? (baselineUpdatedAtRef.current || editor.updatedAt) : undefined,
          voiceoverSettings: { ...editor.voiceoverSettings, pronunciation },
        }),
      }));
      const saved = result.project as VideoProject;
      if (!shouldApplySaveResult({
        requestEpoch,
        currentEpoch: saveEpochRef.current,
        requestProjectId: requestProjectId || saved.id,
        currentProjectId: editor.id || saved.id,
      }) && requestProjectId) {
        // Newer local edits landed while the request was in flight — keep the form, refresh baseline from server stamp only if unchanged epoch later.
        baselineUpdatedAtRef.current = saved.updatedAt;
        setProjects((current) => current.some((item) => item.id === saved.id) ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
        setNotice("Saved on the server; keep editing — newer unsaved changes remain in the form.");
        return;
      }
      setProjects((current) => current.some((item) => item.id === saved.id) ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
      setEditor({
        ...saved,
        updatedAt: saved.updatedAt,
        researchClaims: (saved.researchClaims ?? []).map((claim) => ({ ...claim, sceneIndexes: claim.sceneIndexes ?? [], origin: claim.origin ?? "manual" })),
        reelCollection: saved.reelCollection ?? emptyReelCollection(),
        scenes: saved.scenes.map((scene) => normalizeScene(scene)),
      });
      baselineUpdatedAtRef.current = saved.updatedAt;
      refreshReelPackFrom(saved.reelCollection ?? emptyReelCollection(), saved.renderJobs ?? []);
      void loadVersions(saved.id);
      autosaveSkipRef.current = true;
      setAutosaveState("saved");
      setLastAutosaveAt(new Date().toLocaleTimeString());
      if (typeof window !== "undefined") {
        clearDraftFromStorage(window.localStorage, organizationId, workspaceId, saved.id);
        clearDraftFromStorage(window.localStorage, organizationId, workspaceId, null);
      }
      setNotice("Video brief and storyboard saved to this workspace.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The video project could not be saved.";
      setError(message);
      if (isStaleProjectConflict(message)) setAutosaveState("error");
    }
    finally { setSaving(false); }
  }

  async function generateScript() {
    if (!editor.brief.trim()) { setError("Add a creative brief before asking for a script draft."); return; }
    setGeneratingScript(true); setError(""); setNotice("");
    try {
      const response = await fetch(`${base}/content-drafts/generate`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brief: editor.brief, title: `${editor.title} script`, contentType: "Video script", language: editor.language, tone: editor.voiceoverSettings.style || "Clear", platform: "Video" }) });
      const result = await readJson(response);
      const draft = result.draft as { body: string };
      const providerResult = result.provider as { mode: string; label: string };
      setEditor((current) => ({ ...current, script: draft.body }));
      setNotice(providerResult.mode === "development-demo" ? "A labeled development sample was saved in Content Drafts and copied into the script editor. It is not AI-generated." : `Script draft from ${providerResult.label} is saved in Content Drafts and copied into the editor. Review it before use.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The script draft could not be created."); }
    finally { setGeneratingScript(false); }
  }

  async function prepareTextToVideo() {
    const briefForPrepare = editor.brief.trim()
      || (createHubMode === "script" && editor.script.trim() ? editor.script.trim().slice(0, 500) : "");
    if (!editor.title.trim() || !briefForPrepare) {
      setError(createHubMode === "script"
        ? "Enter a title and script before preparing Script-to-Video."
        : "Enter a title and creative brief before preparing Text-to-Video.");
      return;
    }
    if (createHubMode === "script" && !editor.script.trim()) {
      setError("Paste a script before preparing Script-to-Video.");
      return;
    }
    setPreparingTextToVideo(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/text-to-video-prepare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: editor.title,
          brief: briefForPrepare,
          script: editor.script,
          purpose: editor.purpose,
          audience: editor.audience,
          language: editor.language,
          visualStyle: editor.visualStyle,
          aspectRatio: editor.aspectRatio,
          exportResolution: editor.exportResolution,
          durationSeconds: editor.durationSeconds,
          brandName: editor.brandingSettings.brandName,
          primaryColor: editor.brandingSettings.primaryColor,
          projectId: editor.id,
        }),
      }));
      const scenes = (result.scenes as VideoScene[]).map((scene) => normalizeScene(scene));
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({
        ...current,
        creationMode: "text-to-video",
        script: typeof result.script === "string" ? result.script : current.script,
        scenes,
        durationSeconds: Number(result.durationSeconds) || current.durationSeconds,
      }));
      const refreshed = await readJson(await fetch(`${base}/assets`, { cache: "no-store" }));
      setAssets(refreshed.assets as VideoAsset[]);
      setNotice(typeof result.disclaimer === "string"
        ? `Prepared ${scenes.length} text-card scenes. ${result.disclaimer} Save, then request render for a real MP4.`
        : `Prepared ${scenes.length} conventional text-card scenes. Save, then request render.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Text-to-Video storyboard could not be prepared.");
    } finally {
      setPreparingTextToVideo(false);
    }
  }

  async function importPresentation() {
    if (!presentationAssetId) { setError("Choose a PPTX from the workspace library first."); return; }
    setImportingPresentation(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/presentation-import`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ presentationAssetId, secondsPerSlide, projectId: editor.id }),
      }));
      const scenes = (result.scenes as VideoScene[]).map((scene) => normalizeScene(scene));
      setEditor((current) => ({
        ...current,
        creationMode: "presentation-to-video",
        scenes,
        durationSeconds: Number(result.durationSeconds) || current.durationSeconds,
      }));
      const refreshed = await readJson(await fetch(`${base}/assets`, { cache: "no-store" }));
      setAssets(refreshed.assets as VideoAsset[]);
      const report = result.importReport as { message?: string; skippedSlides?: Array<{ slideNumber: number; title: string; reason: string }> } | undefined;
      setImportSkipSummary(report?.skippedSlides?.length
        ? report.skippedSlides.map((slide) => `Slide ${slide.slideNumber} (${slide.title}): ${slide.reason}`).join(" · ")
        : "");
      setNotice(report?.message || `Imported ${scenes.length} slide stills for conventional presentation-to-video assembly. Review timing, then save.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Presentation import failed."); }
    finally { setImportingPresentation(false); }
  }

  function applyDeliveryPreset() {
    if (!selectedDeliveryPreset) { setError("Choose a delivery preset first."); return; }
    try {
      const next = applyVideoDeliveryPreset(editor, selectedDeliveryPreset);
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({ ...current, aspectRatio: next.aspectRatio, exportResolution: next.exportResolution, durationSeconds: next.durationSeconds }));
      const preset = deliveryPresets.find((item) => item.id === selectedDeliveryPreset);
      setNotice(preset ? `Applied ${preset.label}. ${preset.notes}` : "Delivery preset applied.");
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Delivery preset could not be applied."); }
  }
  function toggleI2vImage(assetId: string) {
    setI2vImageIds((current) => current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId].slice(0, 8));
  }
  async function prepareImageToVideo() {
    setPreparingI2v(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/image-to-video-prepare`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageAssetIds: i2vImageIds,
          prompt: i2vPrompt,
          negativePrompt: i2vNegative,
          motionDescription: i2vMotion,
          cameraMovement: i2vCamera,
          subjectPreservation: i2vSubject,
          visualConsistency: i2vConsistency,
          secondsPerImage: i2vSeconds,
          title: editor.title,
          aspectRatio: editor.aspectRatio,
          exportResolution: editor.exportResolution,
          durationSeconds: editor.durationSeconds,
        }),
      }));
      const scenes = (result.scenes as VideoScene[]).map((scene) => normalizeScene(scene));
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({
        ...current,
        creationMode: "image-to-video",
        scenes,
        script: typeof result.script === "string" ? result.script : current.script,
        durationSeconds: Number(result.durationSeconds) || current.durationSeconds,
      }));
      const blocked = typeof result.aiMotionBlockedReason === "string" ? result.aiMotionBlockedReason : "";
      setNotice(`${result.disclaimer || "Image-to-Video still scenes prepared."} ${blocked} Save, then request render for a real MP4. Use “Record AI generation request” separately when an approved motion backend exists.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image-to-Video could not be prepared.");
    } finally {
      setPreparingI2v(false);
    }
  }
  function prepareVideoToVideo() {
    try {
      const result = buildVideoToVideoScenes({
        sourceVideoAssetId: v2vSourceId,
        prompt: v2vPrompt,
        title: editor.title,
        startSeconds: v2vStart,
        endSeconds: v2vEnd === "" ? null : Number(v2vEnd),
        durationSeconds: v2vDuration,
        includeSourceAudio: v2vIncludeAudio,
      });
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({
        ...current,
        creationMode: result.creationMode,
        scenes: result.scenes.map((scene) => normalizeScene(scene)),
        durationSeconds: result.durationSeconds,
        script: result.script,
      }));
      setNotice(`${result.disclaimer} Save, then request render.`);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Video-to-Video could not be prepared.");
    }
  }
  function toggleClipAsset(assetId: string) {
    setClipAssetIds((current) => current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId]);
  }
  async function runConventionalEnhancement() {
    if (!enhanceSourceId) { setError("Choose a workspace video to enhance."); return; }
    setEnhancing(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/enhance-conventional`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceAssetId: enhanceSourceId,
          projectId: editor.id,
          targetLongEdge: enhanceLongEdge,
          denoise: enhanceDenoise,
          interpolateToFps: enhanceFps === "" ? null : Number(enhanceFps),
        }),
      }));
      const refreshed = await readJson(await fetch(`${base}/assets`, { cache: "no-store" }));
      setAssets(refreshed.assets as VideoAsset[]);
      setNotice(`${result.disclaimer || "Conventional enhancement finished."} AI enhancement was not executed.`);
      setEditor((current) => ({ ...current, creationMode: "video-enhancement" }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Conventional enhancement failed.");
    } finally {
      setEnhancing(false);
    }
  }
  function prepareClipToVideo() {
    try {
      const result = buildClipToVideoScenes({
        clips: clipAssetIds.map((assetId, index) => ({ assetId, title: `Clip ${index + 1}`, durationSeconds: clipSeconds })),
        narrationSeed: clipNarration,
        defaultSecondsPerClip: clipSeconds,
      });
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({
        ...current,
        creationMode: result.creationMode,
        scenes: result.scenes.map((scene) => normalizeScene(scene)),
        durationSeconds: result.durationSeconds,
        script: result.script,
      }));
      setNotice(`${result.disclaimer} Save, then request render.`);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Clip-to-Video could not be prepared.");
    }
  }
  function buildImageSequence() {
    try {
      const result = buildImageSequenceScenes({
        imageAssetIds: sequenceImageIds,
        secondsPerImage: sequenceSeconds,
        titlePrefix: editor.title || "Frame",
        transition: "fade",
      });
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({
        ...current,
        creationMode: result.creationMode,
        scenes: result.scenes.map((scene) => normalizeScene(scene)),
        durationSeconds: result.durationSeconds,
        script: result.script || current.script,
      }));
      setNotice(`${result.disclaimer} Save, then request render.`);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Image sequence could not be built.");
    }
  }
  function toggleSequenceImage(assetId: string) {
    setSequenceImageIds((current) => current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId]);
  }
  function buildProductMarketing() {
    try {
      const result = buildProductImageMarketingScenes({
        productName: productName || editor.title,
        valueProposition: productValue || editor.brief,
        callToAction: productCta,
        imageAssetIds: productImageIds,
        secondsPerImage: productSeconds,
      });
      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);
      setEditor((current) => ({
        ...current,
        creationMode: result.creationMode,
        scenes: result.scenes.map((scene) => normalizeScene(scene)),
        durationSeconds: result.durationSeconds,
        script: result.script,
        brandingSettings: { ...current.brandingSettings, enabled: true, brandName: current.brandingSettings.brandName || productName || current.title },
      }));
      setNotice(`Built ${result.scenes.length} conventional product still scenes. Save, then request a local FFmpeg render. No AI product animation was created.`);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Product marketing scenes could not be built."); }
  }
  function toggleProductImage(assetId: string) {
    setProductImageIds((current) => current.includes(assetId) ? current.filter((id) => id !== assetId) : [...current, assetId].slice(0, 20));
  }

  function applyHighlights() {
    try {
      const ranges = highlightDraft.split("\n").map((line) => line.trim()).filter(Boolean).map((line, index) => {
        const [startRaw, endRaw, ...titleParts] = line.split(",");
        return {
          startSeconds: Number(startRaw),
          endSeconds: Number(endRaw),
          title: titleParts.join(",").trim() || `Highlight ${index + 1}`,
        };
      });
      const built = buildScenesFromHighlightRanges(highlightSourceId, ranges);
      const reelCollection = buildReelCollectionFromHighlights(highlightSourceId, ranges, {
        aspectRatio: editor.aspectRatio,
        exportResolution: editor.exportResolution === "4K" ? "HD" : editor.exportResolution,
        brandingEnabled: editor.brandingSettings.enabled,
      });
      setEditor((current) => ({
        ...current,
        creationMode: "long-video-repurposing",
        scenes: built.scenes.map((scene) => normalizeScene(scene)),
        durationSeconds: built.durationSeconds,
        reelCollection,
      }));
      refreshReelPackFrom(reelCollection, editor.renderJobs ?? []);
      setNotice(`Built ${built.scenes.length} manual highlight scenes and ${reelCollection.reels.length} reels. This is not automatic AI discovery.`);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Highlight ranges could not be applied."); }
  }

  function applyTranscriptHighlights() {
    try {
      if (!highlightSourceId) throw new Error("Choose a long source video before scoring a pasted transcript.");
      const cues = parseTranscriptCuesFromText(transcriptDraft);
      if (!cues.length) throw new Error("Paste transcript lines as start,end,text (seconds). This is not speech recognition.");
      const highlights = scoreHighlightsFromTranscript(cues);
      if (!highlights.length) throw new Error("No highlight-sized segments found in the pasted transcript.");
      const ranges = highlights.map((item) => ({ startSeconds: item.startSeconds, endSeconds: item.endSeconds, title: item.title }));
      const built = buildScenesFromHighlightRanges(highlightSourceId, ranges);
      const reelCollection = buildReelCollectionFromHighlights(highlightSourceId, ranges, {
        aspectRatio: editor.aspectRatio,
        exportResolution: editor.exportResolution === "4K" ? "HD" : editor.exportResolution,
        brandingEnabled: editor.brandingSettings.enabled,
      });
      const draftLines = ranges.map((range) => `${range.startSeconds},${range.endSeconds},${range.title}`).join("\n");
      setHighlightDraft(draftLines);
      setEditor((current) => ({
        ...current,
        creationMode: "long-video-repurposing",
        scenes: built.scenes.map((scene) => normalizeScene(scene)),
        durationSeconds: built.durationSeconds,
        reelCollection,
      }));
      refreshReelPackFrom(reelCollection, editor.renderJobs ?? []);
      setNotice(`Heuristic transcript scoring produced ${highlights.length} reel candidate(s). Not ASR and not embedding AI — paste/import only until ASR_PROVIDER_APPROVED.`);
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Pasted transcript could not be scored."); }
  }

  async function requestReelPack() {
    if (!editor.id) { setError("Save this video project before queueing reel exports."); return; }
    if (!editor.reelCollection.reels.length) { setError("Add manual reels before requesting a reel pack."); return; }
    setRequestingReelPack(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(editor.id)}/reel-pack-jobs`, {
        method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() },
      }));
      const jobs = result.jobs as VideoJob[];
      setEditor((current) => ({ ...current, renderJobs: [...jobs, ...(current.renderJobs ?? []).filter((existing) => !jobs.some((job) => job.id === existing.id))] }));
      setProjects((current) => current.map((project) => project.id === editor.id
        ? { ...project, renderJobs: [...jobs, ...(project.renderJobs ?? []).filter((existing) => !jobs.some((job) => job.id === existing.id))] }
        : project));
      refreshReelPackFrom(editor.reelCollection, jobs);
      setNotice(`Queued ${jobs.length} reel export job(s). Each reel renders independently; partial failures can be retried.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Reel-pack exports could not be queued."); }
    finally { setRequestingReelPack(false); }
  }

  async function cancelReelPack() {
    if (!editor.id) return;
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(editor.id)}/reel-pack-jobs`, { method: "DELETE" }));
      const jobs = result.jobs as VideoJob[];
      setEditor((current) => ({
        ...current,
        renderJobs: (current.renderJobs ?? []).map((item) => jobs.find((job) => job.id === item.id) ?? item),
      }));
      setNotice("Active reel-pack jobs were cancelled or marked for cancellation.");
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Reel-pack cancellation failed."); }
  }

  async function requestRender() {
    if (!editor.id) { setError("Save this video project before requesting a render."); return; }
    if (renderBlockedReason) { setError(renderBlockedReason); return; }
    setRequestingRender(true); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(editor.id)}/render-jobs`, { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() } }));
      const job = result.job as VideoJob;
      setEditor((current) => ({ ...current, renderJobs: [job, ...(current.renderJobs ?? [])] }));
      setProjects((current) => current.map((project) => project.id === editor.id ? { ...project, renderJobs: [job, ...(project.renderJobs ?? [])] } : project));
      setNotice(job.status === "QUEUED" ? "Render queued for the local worker." : job.errorMessage || "Render request saved; no video has been rendered yet.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The render request could not be saved."); }
    finally { setRequestingRender(false); }
  }

  async function changeJob(job: VideoJob, action: "retry" | "cancel") {
    try {
      const result = await readJson(await fetch(`${base}/video-render-jobs/${encodeURIComponent(job.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) }));
      const updated = result.job as VideoJob;
      setEditor((current) => ({ ...current, renderJobs: (current.renderJobs ?? []).map((item) => item.id === job.id ? updated : item) }));
      setNotice(action === "retry" ? "Render request was safely retried." : "Render request cancelled.");
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The render request could not be changed."); }
  }

  async function restoreVersion(version: VideoVersion) {
    if (!editor.id) return;
    if (!window.confirm(`Restore version ${version.versionNumber}? The restored copy will be saved as a new version. Any unsaved edits currently in this form will be replaced.`)) return;
    setRestoringVersionId(version.id); setError(""); setNotice("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(editor.id)}/versions`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ versionId: version.id }),
      }));
      const restored = result.project as VideoProject;
      setProjects((current) => current.map((project) => project.id === restored.id ? restored : project));
      setEditor({
        ...restored,
        researchClaims: (restored.researchClaims ?? []).map((claim) => ({ ...claim, sceneIndexes: claim.sceneIndexes ?? [], origin: claim.origin ?? "manual" })),
        reelCollection: restored.reelCollection ?? emptyReelCollection(),
        scenes: restored.scenes.map((scene) => normalizeScene(scene)),
      });
      setPronunciationText(restored.voiceoverSettings.pronunciation.map((item) => `${item.term}=${item.pronunciation}`).join("\n"));
      refreshReelPackFrom(restored.reelCollection ?? emptyReelCollection(), restored.renderJobs ?? []);
      setNotice(`Version ${version.versionNumber} restored and saved as a new version.`);
      await loadVersions(restored.id);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The selected video version could not be restored."); }
    finally { setRestoringVersionId(""); }
  }

  async function remove(project: VideoProject) {
    if (!window.confirm(`Delete “${project.title}” and its render request records?`)) return;
    try {
      await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(project.id)}`, { method: "DELETE" }));
      setProjects((current) => current.filter((item) => item.id !== project.id));
      if (editor.id === project.id) startNew();
      setNotice("Video project deleted."); setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The video project could not be deleted."); }
  }

  function getProductionKit(): ProductionMediaKit {
    return editor.presenterSettings.productionKit || {
      selected: [],
      understanding: null,
      promptVersions: [],
      activePromptVersionId: null,
      qualityPreference: "BEST_AVAILABLE",
    };
  }

  function setProductionKit(next: ProductionMediaKit) {
    setEditor((current) => ({
      ...current,
      presenterSettings: {
        ...current.presenterSettings,
        productionKit: next,
      },
    }));
  }

  function getReferencePacks(): ProductionReferencePacks {
    return editor.presenterSettings.referencePacks || emptyReferencePacks();
  }

  function setReferencePacks(next: ProductionReferencePacks) {
    setEditor((current) => ({
      ...current,
      presenterSettings: { ...current.presenterSettings, referencePacks: next },
    }));
  }

  function getCategoryPanelSettings(): CategoryPanelSettings {
    return editor.presenterSettings.categoryPanelSettings || { ...EMPTY_CATEGORY_PANEL_SETTINGS };
  }

  function patchCategoryPanelSettings(patch: Partial<CategoryPanelSettings>) {
    setEditor((current) => ({
      ...current,
      presenterSettings: {
        ...current.presenterSettings,
        categoryPanelSettings: { ...getCategoryPanelSettings(), ...patch },
      },
    }));
  }

  function addReferenceEntry(kind: keyof Omit<ProductionReferencePacks, "likenessConsent">) {
    const packs = getReferencePacks();
    const entry: ReferenceEntry = {
      id: `ref-${kind}-${Date.now()}`,
      name: kind === "brands" ? "Brand" : kind.slice(0, -1).replace(/^\w/, (c) => c.toUpperCase()),
      notes: "",
      assetIds: [],
    };
    setReferencePacks({ ...packs, [kind]: [...packs[kind], entry] });
  }

  function toggleLibraryAsset(asset: VideoAsset) {
    const kit = getProductionKit();
    const exists = kit.selected.find((item) => item.assetId === asset.id);
    if (exists) {
      setProductionKit({ ...kit, selected: kit.selected.filter((item) => item.assetId !== asset.id) });
      return;
    }
    const item: SelectedMediaItem = {
      assetId: asset.id,
      role: inferDefaultRole(asset.mimeType, asset.originalName),
      sceneIndexes: [],
    };
    setProductionKit({ ...kit, selected: [...kit.selected, item] });
  }

  function updateSelectedMediaRole(assetId: string, role: MediaAssetRole) {
    const kit = getProductionKit();
    setProductionKit({
      ...kit,
      selected: kit.selected.map((item) => item.assetId === assetId ? { ...item, role } : item),
    });
  }

  function updateSelectedMediaDescription(assetId: string, manualDescription: string) {
    const kit = getProductionKit();
    setProductionKit({
      ...kit,
      selected: kit.selected.map((item) => item.assetId === assetId
        ? { ...item, manualDescription: manualDescription.slice(0, 1000) }
        : item),
    });
  }

  function updateActivePromptDraft(patch: Partial<PromptVersionRecord>) {
    if (!activePromptDraft) return;
    const next = { ...activePromptDraft, ...patch };
    setActivePromptDraft(next);
    const kit = getProductionKit();
    setProductionKit({
      ...kit,
      activePromptVersionId: next.id,
      promptVersions: (kit.promptVersions || []).map((version) => version.id === next.id ? next : version),
    });
  }

  function restorePromptVersion(version: PromptVersionRecord) {
    setActivePromptDraft(version);
    const kit = getProductionKit();
    setProductionKit({ ...kit, activePromptVersionId: version.id });
    setNotice(`Restored prompt draft “${version.label}”. Edit freely — no generation spend.`);
  }

  function assignMediaToScene(assetId: string, sceneIndex: number) {
    const kit = getProductionKit();
    const selected = kit.selected.find((item) => item.assetId === assetId);
    const removing = Boolean(selected?.sceneIndexes?.includes(sceneIndex));
    const nextKit: ProductionMediaKit = {
      ...kit,
      selected: kit.selected.map((item) => {
        if (item.assetId !== assetId) return item;
        const sceneIndexes = removing
          ? (item.sceneIndexes || []).filter((value) => value !== sceneIndex)
          : [...(item.sceneIndexes || []), sceneIndex];
        return { ...item, sceneIndexes };
      }),
    };
    setProductionKit(nextKit);
    if (!selected) return;
    const scenes = editor.scenes.map((scene, index) => {
      if (index !== sceneIndex) return scene;
      if (selected.role === "voice-audio") {
        return {
          ...scene,
          voiceoverAssetReference: removing && scene.voiceoverAssetReference === assetId ? "" : assetId,
        };
      }
      if (selected.role === "logo" || selected.role === "music-audio") return scene;
      return {
        ...scene,
        assetReference: removing && scene.assetReference === assetId ? "" : assetId,
      };
    });
    commitScenes(scenes);
  }

  async function analyzeSelectedMedia() {
    const kit = getProductionKit();
    if (!kit.selected.length) {
      setError("Select at least one library asset before analyzing media.");
      return;
    }
    setAnalyzingMedia(true);
    setError("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/media-analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selectedMedia: kit.selected }),
      }));
      const understanding = result.understanding as MediaUnderstandingReport;
      setProductionKit({ ...kit, understanding });
      setNotice(String(result.notice || "Media analysis complete (metadata/manual only)."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Media analysis failed.");
    } finally {
      setAnalyzingMedia(false);
    }
  }

  async function improvePromptDraft() {
    const kit = getProductionKit();
    const originalPrompt = (productionIdea.trim() || editor.brief.trim() || editor.title.trim());
    if (originalPrompt.length < 8) {
      setError("Enter an idea/prompt before enhancing.");
      return;
    }
    setEnhancingPrompt(true);
    setError("");
    try {
      const result = await readJson(await fetch(`${projectsEndpoint}/prompt-enhance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalPrompt,
          selectedMedia: kit.selected,
          understanding: kit.understanding,
          productionCategoryId,
          creationMode: editor.creationMode,
          visualStyle: editor.visualStyle,
          targetAudience: editor.audience,
          platformHint: editor.videoType,
          durationSeconds: editor.durationSeconds,
          aspectRatio: editor.aspectRatio,
          sceneCount: editor.scenes.length,
          preferLocalTextProvider: preferLocalPromptProvider,
          referencePacks: getReferencePacks(),
        }),
      }));
      const version = result.version as PromptVersionRecord;
      setActivePromptDraft(version);
      setProductionKit({
        ...kit,
        promptVersions: [...(kit.promptVersions || []), version].slice(-30),
        activePromptVersionId: version.id,
      });
      setNotice(String(result.notice || version.honestyNotice || "Prompt drafts ready. Edit before any generation."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Prompt enhancement failed.");
    } finally {
      setEnhancingPrompt(false);
    }
  }

  function fitStoryboardDurations() {
    try {
      commitScenes(fitSceneDurationsToTarget(editor.scenes, editor.durationSeconds));
      setNotice(`Scene durations fitted to ${editor.durationSeconds}s project target.`);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not fit scene durations.");
    }
  }

  function applyScriptNarrations() {
    try {
      commitScenes(applyScriptToSceneNarrations(editor.scenes, editor.script || editor.brief));
      setNotice("Script text applied to scene narration (conventional text only — not TTS).");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not apply script to scenes.");
    }
  }

  function applyKitToScenes() {
    try {
      const next = assignKitAssetsToScenes(editor.scenes, getProductionKit());
      commitScenes(next);
      const readiness = describeConventionalProductionReadiness({
        scenes: next,
        hasMusic: editor.musicSettings.choice.startsWith("asset:"),
        hasLogo: Boolean(editor.brandingSettings.logoReference),
      });
      setNotice(
        readiness.canConventionalExport
          ? `Kit assets assigned. Finished timeline ${readiness.finishedDurationSeconds}s — ready for conventional export.`
          : `Kit applied. ${readiness.missingVisual} scene(s) still missing visuals.`,
      );
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not assign kit assets.");
    }
  }

  function seedSceneCaptions() {
    try {
      commitScenes(seedCaptionsFromNarration(editor.scenes));
      setNotice("Seeded caption cues from narration where cues were empty.");
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not seed captions.");
    }
  }

  function requestSceneRegeneration(sceneIndex: number) {
    const scene = editor.scenes[sceneIndex];
    if (!scene) return;
    // A per-scene AI provider selection overrides the project's conventional
    // FFmpeg export engine. Only block scenes that have no AI provider picked.
    if (!scene.providerId && (scene.generationStatus === "conventional_only" || scene.compatibleEngine === "ffmpeg-conventional")) {
      setNotice(`Scene ${sceneIndex + 1} is marked conventional-only. Use Export MP4 / mode prepare — AI regen is unavailable for this engine.`);
      setError("");
      return;
    }
    void requestAiGeneration({ sceneIndex });
  }

  async function runProductionPlanner() {
    const description = (productionIdea.trim() || editor.brief.trim() || editor.title.trim());
    if (description.length < 12) {
      setError("Describe the production in a short sentence (or fill the creative brief) before planning.");
      return;
    }
    setPlanningProduction(true);
    setError("");
    try {
      const kit = getProductionKit();
      const result = await readJson(await fetch(`${projectsEndpoint}/production-plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          preferredCategoryId: productionCategoryId,
          language: editor.language,
          targetDurationSeconds: editor.durationSeconds,
          audienceHint: editor.audience,
          platformHint: editor.videoType,
          aspectRatio: editor.aspectRatio,
          qualityPreference: kit.qualityPreference,
          enhancedPrompt: activePromptDraft?.improvedProfessional || undefined,
          selectedMedia: kit.selected,
          understanding: kit.understanding,
          referencePacks: getReferencePacks(),
          categoryPanelSettings: getCategoryPanelSettings(),
        }),
      }));
      const plan = result.plan as ProductionPlan;
      setProductionPlan(plan);
      setProductionCategoryId(plan.productionType);
      setNotice("Editable production plan ready (media-aware). Review before any AI generation. No spend was authorized.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Production planning failed.");
    } finally {
      setPlanningProduction(false);
    }
  }

  function applyProductionPlanToEditor() {
    if (!productionPlan) return;
    setUndoStack((stack) => [...stack.slice(-39), editor]);
    setRedoStack([]);
    const kit = getProductionKit();
    const estimate = estimatePrunaStoryboardCost({
      shotCount: productionPlan.storyboard.length,
      videoSeconds: productionPlan.storyboard.reduce((total, shot) => total + shot.estimatedSeconds, 0),
    });
    setEditor((current) => ({
      ...current,
      title: current.title === "Untitled video" || !current.title.trim()
        ? `${productionPlan.productionTypeName} draft`.slice(0, 120)
        : current.title,
      brief: productionPlan.brief,
      script: productionPlan.script,
      purpose: productionPlan.purpose.slice(0, 100),
      videoType: productionPlan.productionTypeName.slice(0, 100),
      visualStyle: productionPlan.visualStyle.slice(0, 120),
      audience: productionPlan.targetAudience.slice(0, 300),
      language: productionPlan.voiceAndLanguage.slice(0, 80),
      durationSeconds: productionPlan.durationSeconds,
      aspectRatio: (["9:16", "16:9", "1:1", "4:5", "3:2"].includes(productionPlan.aspectRatio)
        ? productionPlan.aspectRatio
        : current.aspectRatio) as Editor["aspectRatio"],
      exportResolution: productionPlan.qualityRecommendation?.exportResolution || current.exportResolution,
      creationMode: (VIDEO_CREATION_MODES.some((mode) => mode.id === productionPlan.recommendedCreationMode)
        ? productionPlan.recommendedCreationMode
        : current.creationMode) as Editor["creationMode"],
      scenes: productionPlan.storyboard.map((scene) => normalizeScene({
        title: scene.title,
        durationSeconds: scene.estimatedSeconds,
        narration: scene.narration,
        visualDirection: `${scene.sceneDescription}\nCamera: ${scene.cameraMovement}\nPrompt: ${scene.sceneSpecificPrompt}`.slice(0, 1500),
        assetReference: scene.sourceAssetIds[0] || "",
        transition: ["cut", "fade", "dissolve", "wipe-left", "wipe-right"].includes(scene.transition)
          ? scene.transition
          : "cut",
        generationPrompt: scene.sceneSpecificPrompt,
        cameraInstructions: scene.cameraMovement,
        lightingComposition: scene.lightingComposition,
        compatibleEngine: scene.compatibleEngine,
        generationStatus: scene.generationStatus,
      })),
      presenterSettings: {
        ...current.presenterSettings,
        storyboardWorkflow: {
          status: "storyboard_review",
          referenceImageAssetId: current.presenterSettings.storyboardWorkflow?.referenceImageAssetId || "",
          estimatedCostInr: estimate.draftTotalInr,
          actualCostInr: current.scenes.reduce((total, scene) => total + (scene.costInr || 0), 0),
        },
        productionCategoryId: productionPlan.productionType,
        productionKit: {
          ...kit,
          selected: productionPlan.selectedMedia || kit.selected,
          qualityPreference: (productionPlan.qualityRecommendation?.preference || kit.qualityPreference || "BEST_AVAILABLE") as QualityPreferenceId,
        },
      },
    }));
    setProductionCategoryId(productionPlan.productionType);
    setNotice("Plan applied with scene asset references. Edit freely before Save / Generate AI / Export.");
    setStudioNav("storyboard");
  }

  const filteredLibraryAssets = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    const filtered = assets.filter((asset) => {
      if (libraryKind === "image" && !asset.mimeType.startsWith("image/")) return false;
      if (libraryKind === "video" && !asset.mimeType.startsWith("video/")) return false;
      if (libraryKind === "audio" && !asset.mimeType.startsWith("audio/")) return false;
      if (!q) return true;
      return asset.originalName.toLowerCase().includes(q)
        || (asset.description || "").toLowerCase().includes(q)
        || (asset.tags || []).some((tag) => tag.toLowerCase().includes(q));
    });
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (librarySort === "name_asc") return a.originalName.localeCompare(b.originalName);
      if (librarySort === "name_desc") return b.originalName.localeCompare(a.originalName);
      if (librarySort === "size_asc") return a.sizeBytes - b.sizeBytes;
      if (librarySort === "size_desc") return b.sizeBytes - a.sizeBytes;
      if (librarySort === "created_asc") return a.createdAt.localeCompare(b.createdAt);
      return b.createdAt.localeCompare(a.createdAt);
    });
    return sorted;
  }, [assets, libraryKind, librarySearch, librarySort]);

  const inspectorMediaGroups = useMemo(() => groupInspectorMedia(assets).slice(0, 14), [assets]);
  const visibleTimelineTracks = useMemo(
    () => multiTrack.tracks.filter((track) => (
      track !== "music"
      && (track === "video" || multiTrack.clips.some((clip) => clip.track === track))
    )),
    [multiTrack.tracks, multiTrack.clips],
  );

  const inputClass = "vs-field";
  const labelClass = "vs-label";
  const selectOptions: Record<string, string[]> = {
    purpose: ["Brand awareness", "Product education", "Promotional campaign", "Customer story", "Training", "Event invitation", "Corporate overview", "Educational explainer", "Documentary style", "Other"],
    videoType: [
      ...VIDEO_PRODUCTION_CATEGORIES.map((category) => category.name),
      "Short-form social video",
      "Long-form explainer",
      "Product showcase",
      "Company profile",
      "Presenter-led video",
      "Cinematic montage",
      "Tutorial",
      "Marketing promo",
      "Other",
    ],
    visualStyle: ["Cinematic", "Documentary", "Clean and minimal", "Energetic", "Editorial", "Corporate polished", "Animated", "Custom"],
    language: ["English (US)", "English (UK)", "Indian English", "Hindi", "Hinglish", "Marathi", "Bengali", "Tamil", "Telugu", "Kannada", "Malayalam", "Gujarati", "Punjabi", "Urdu", "Spanish", "French", "Portuguese (BR)", "Arabic", "Mandarin", "Japanese", "Korean", "Indonesian", "Other"],
  };
  function selectField(key: "purpose" | "videoType" | "visualStyle" | "language", label: string) {
    return <label className={labelClass}>{label}<select value={editor[key]} onChange={(event) => update(key, event.target.value)} className={inputClass}>{selectOptions[key].map((option) => <option key={option}>{option}</option>)}</select></label>;
  }

  const visibleCreateHubModes = VIDEO_PRODUCT_FOCUS
    ? CREATE_HUB_MODES.filter((mode) => (VIDEO_FOCUS_HUB_MODES as readonly string[]).includes(mode.id))
    : CREATE_HUB_MODES;
  const visibleLibraryTabs = (
    VIDEO_PRODUCT_FOCUS
      ? ([["images", "Images"], ["videos", "Videos"], ["voices", "Music / audio"]] as Array<[LibraryTab, string]>)
      : ([["avatars", "Avatars"], ["images", "Images"], ["voices", "Voices"], ["videos", "Videos"]] as Array<[LibraryTab, string]>)
  );

  const activeSceneIndex = sceneIndexAtPlayhead(editor.scenes, playheadSeconds);
  const activeScene = editor.scenes[activeSceneIndex] || editor.scenes[0];
  const activeSceneAsset = activeScene?.assetReference
    ? assets.find((asset) => asset.id === activeScene.assetReference)
    : undefined;
  const activeSceneIsVideo = Boolean(activeSceneAsset?.mimeType.startsWith("video/"));
  const activeSceneIsImage = Boolean(activeSceneAsset?.mimeType.startsWith("image/"));
  const hasStoryboardMedia = editor.scenes.some((scene) => Boolean(scene.assetReference));

  function applyStudioTemplate(template: StudioTemplate) {
    stopPlayback();
    setUndoStack((stack) => [...stack.slice(-39), editor]);
    setRedoStack([]);
    const mode = template.creationMode === "script-to-video" ? "text-to-video" : template.creationMode;
    setEditor((current) => ({
      ...current,
      title: template.titleSeed,
      brief: template.briefSeed,
      script: template.scriptSeed || current.script,
      creationMode: mode,
      aspectRatio: template.aspectRatio,
      durationSeconds: template.durationSeconds,
      visualStyle: template.visualStyle,
    }));
    if (template.creationMode === "script-to-video") selectCreateHubMode("script");
    else if (template.creationMode === "image-to-video") selectCreateHubMode("images");
    else if (template.creationMode === "video-to-video") selectCreateHubMode("video");
    else selectCreateHubMode("text");
    setStudioModality("video");
    setToolsChatMode("tools");
    setStudioNav("modes");
    setNotice(`Template “${template.title}” applied. Review Create, then Prepare → Save → Export.`);
  }

  function applyDirectorSlotsToEditor(slots: DirectorChatSlots) {
    const fields = slotsToEditorFields(slots);
    selectCreateHubMode(fields.hubMode);
    setUndoStack((stack) => [...stack.slice(-39), editor]);
    setRedoStack([]);
    setEditor((current) => ({
      ...current,
      title: fields.title,
      brief: fields.brief,
      script: fields.script,
      durationSeconds: fields.durationSeconds,
      aspectRatio: fields.aspectRatio,
      visualStyle: fields.visualStyle,
      audience: fields.audience,
      language: fields.language,
      purpose: fields.purpose,
      creationMode: fields.hubMode === "images"
        ? "image-to-video"
        : fields.hubMode === "video"
          ? "video-to-video"
          : "text-to-video",
    }));
    if (fields.i2vPrompt) setI2vPrompt(fields.i2vPrompt.slice(0, 2000));
    if (fields.v2vPrompt) setV2vPrompt(fields.v2vPrompt.slice(0, 2000));
    return fields;
  }

  function resetDirectorChat() {
    setDirectorSlots(emptyDirectorSlots());
    setDirectorPhase("idle");
    setDirectorAwaiting("topic");
    setChatLog([openingDirectorMessage()]);
    setChatPrompt("");
  }

  async function runDirectorGenerate(slots: DirectorChatSlots) {
    const fields = applyDirectorSlotsToEditor(slots);
    setToolsChatMode("chat");
    setStudioNav("chat");
    setStudioModality("video");

    if (fields.hubMode === "images" && !i2vImageIds.length) {
      setLibraryTab("images");
      setStudioNav("libraries");
      setToolsChatMode("tools");
      const message = "Brief saved. Pick one or more images in Libraries, then press Generate on Create — or return to Chat and say “Yes, generate” after selecting.";
      setChatLog((log) => [...log, { role: "system", text: message, choices: ["Open Create", "Yes, generate"] }]);
      setNotice(message);
      setDirectorPhase("ready");
      setDirectorAwaiting("confirm");
      return;
    }
    if (fields.hubMode === "video" && !v2vSourceId) {
      setLibraryTab("videos");
      setStudioNav("libraries");
      setToolsChatMode("tools");
      const message = "Brief saved. Pick a source clip in Libraries → Videos, then Generate on Create — or confirm again in Chat after selecting.";
      setChatLog((log) => [...log, { role: "system", text: message, choices: ["Open Create", "Yes, generate"] }]);
      setNotice(message);
      setDirectorPhase("ready");
      setDirectorAwaiting("confirm");
      return;
    }

    setDirectorGenerating(true);
    try {
      await generateLikeOpenArt({
        hubMode: fields.hubMode,
        title: fields.title,
        brief: fields.brief,
        script: fields.script,
        durationSeconds: fields.durationSeconds,
        aspectRatio: fields.aspectRatio,
        visualStyle: fields.visualStyle,
        audience: fields.audience,
        language: fields.language,
        purpose: fields.purpose,
        i2vPrompt: fields.i2vPrompt,
        v2vPrompt: fields.v2vPrompt,
      });
      setChatLog((log) => [...log, {
        role: "system",
        text: "Generate started from chat. Watch the canvas / Jobs for storyboard and export progress. Say “Start over” for a new brief.",
        choices: ["Start over", "Open Create"],
      }]);
      setToolsChatMode("tools");
      setStudioNav("jobs");
    } finally {
      setDirectorGenerating(false);
    }
  }

  function routeChatPrompt(raw: string) {
    const text = raw.trim();
    if (!text) return;
    if (/^open create$/i.test(text)) {
      setChatLog((log) => [...log, { role: "user", text }, { role: "system", text: "Opening Create with your current brief." }]);
      setChatPrompt("");
      setToolsChatMode("tools");
      setStudioNav("modes");
      setStudioModality("video");
      return;
    }

    setChatLog((log) => [...log, { role: "user", text }]);
    setChatPrompt("");

    const result = processDirectorTurn({
      text,
      slots: directorSlots,
      phase: directorPhase,
      awaitingSlot: directorAwaiting,
    });

    setDirectorSlots(result.slots);
    setDirectorPhase(result.phase);
    setDirectorAwaiting(result.awaitingSlot ?? null);

    if (result.modality) setStudioModality(result.modality);
    if (result.libraryRoute) {
      setStudioNav("libraries");
      setLibraryTab(result.libraryRoute);
      setToolsChatMode("tools");
    }

    if (result.slots.topic) {
      applyDirectorSlotsToEditor(result.slots);
    }

    setChatLog((log) => [...log, ...result.replies]);

    if (result.shouldGenerate) {
      void runDirectorGenerate(result.slots);
      return;
    }

    if (result.phase === "routed_library") {
      setNotice(result.replies[0]?.text || "Opened library.");
    } else {
      setToolsChatMode("chat");
      setStudioNav("chat");
      setNotice("Director is collecting your video brief in Chat.");
    }
  }

  function selectCreateHubMode(mode: CreateHubMode) {
    const nextMode = VIDEO_PRODUCT_FOCUS && mode === "more" ? "text" : mode;
    setCreateHubMode(nextMode);
    const mapped = CREATE_HUB_MODES.find((item) => item.id === nextMode)?.creationMode;
    if (mapped) {
      update("creationMode", mapped as Editor["creationMode"]);
    }
  }

  function applyAvatarCatalog(entry: AvatarCatalogEntry, portraitAssetId?: string) {
    const packs = editor.presenterSettings.referencePacks || emptyReferencePacks();
    const presenter: ReferenceEntry = {
      id: entry.id,
      name: entry.name,
      notes: entry.notes,
      assetIds: portraitAssetId ? [portraitAssetId] : [],
    };
    const nextPacks: ProductionReferencePacks = {
      ...packs,
      presenters: [presenter, ...packs.presenters.filter((item) => item.id !== entry.id)].slice(0, 12),
    };
    setSelectedAvatarId(entry.id);
    setUndoStack((stack) => [...stack.slice(-39), editor]);
    setRedoStack([]);
    setEditor((current) => ({
      ...current,
      presenterSettings: {
        ...current.presenterSettings,
        enabled: true,
        description: `${entry.name} · ${entry.role} · ${entry.style}. ${entry.look}`,
        referencePacks: nextPacks,
      },
      brandingSettings: portraitAssetId
        ? { ...current.brandingSettings, enabled: true, logoReference: portraitAssetId }
        : current.brandingSettings,
    }));
    setNotice(
      portraitAssetId
        ? `Avatar “${entry.name}” applied with portrait PiP overlay. Lip-sync AI remains unavailable.`
        : `Avatar “${entry.name}” selected. Upload a portrait in Libraries → Images and attach it for PiP. Lip-sync AI remains unavailable.`,
    );
  }

  function applyVoicePreset(entry: VoiceCatalogEntry) {
    setSelectedVoicePresetId(entry.id);
    setUndoStack((stack) => [...stack.slice(-39), editor]);
    setRedoStack([]);
    setEditor((current) => ({
      ...current,
      voiceoverSettings: {
        ...current.voiceoverSettings,
        gender: entry.gender,
        language: entry.language,
        style: entry.style,
      },
    }));
    setNotice(`${entry.name} voice preset applied. ${entry.notes}`);
  }

  function assignVoiceAssetToScenes(assetId: string) {
    setUndoStack((stack) => [...stack.slice(-39), editor]);
    setRedoStack([]);
    setEditor((current) => ({
      ...current,
      voiceoverSettings: { ...current.voiceoverSettings, enabled: true },
      scenes: current.scenes.map((scene) => ({
        ...scene,
        voiceoverAssetReference: assetId,
      })),
    }));
    const asset = assets.find((item) => item.id === assetId);
    setNotice(`Assigned “${asset?.originalName || "voice clip"}” to all scenes. Save, then Export to mix audio.`);
  }

  function assignLibraryImageToI2v(assetId: string) {
    toggleI2vImage(assetId);
    selectCreateHubMode("images");
    setStudioNav("modes");
    setNotice("Image added for Images-to-Video. Review selection on Create, then Prepare.");
  }

  function assignLibraryVideoToV2v(assetId: string) {
    setV2vSourceId(assetId);
    selectCreateHubMode("video");
    setStudioNav("modes");
    setNotice("Source clip selected for Video-to-Video. Open Create → Prepare.");
  }

  const imageLibraryAssets = useMemo(
    () => assets.filter((asset) => libraryTagForMime(asset.mimeType) === "image"),
    [assets],
  );
  const videoLibraryAssets = useMemo(
    () => assets.filter((asset) => libraryTagForMime(asset.mimeType) === "video"),
    [assets],
  );
  const voiceLibraryAssets = useMemo(
    () => assets.filter((asset) => libraryTagForMime(asset.mimeType) === "voice"),
    [assets],
  );
  const avatarPortraitAssets = useMemo(() => {
    const tagged = imageLibraryAssets.filter((asset) => isAvatarTagged(asset));
    return (tagged.length ? tagged : imageLibraryAssets).slice(0, 40);
  }, [imageLibraryAssets]);

  const prepareBlockedReason = createHubMode === "script"
    ? (!editor.title.trim()
      ? "Add a video title first."
      : !editor.script.trim()
        ? "Add a script on Create or Script, then Prepare."
        : "")
    : createHubMode === "images"
      ? (!i2vImageIds.length
        ? "Add at least one image."
        : !i2vPrompt.trim()
          ? "Add a short motion / scene prompt."
          : "")
      : createHubMode === "video"
        ? (!v2vSourceId ? "Add or choose a source video." : "")
        : (!editor.title.trim()
          ? "Add a video title first."
          : !editor.brief.trim()
            ? "Add a creative brief first."
            : "");
  const saveBlockedReason = !editor.title.trim()
    ? "Add a video title first."
    : !editor.brief.trim() && !editor.script.trim()
      ? "Add a creative brief or script first."
      : "";
  const exportStepReason = !editor.id
    ? "Save the project first."
    : renderBlockedReason || "";

  function runPrimaryPrepare() {
    if (createHubMode === "images") {
      void prepareImageToVideo();
      return;
    }
    if (createHubMode === "video") {
      prepareVideoToVideo();
      return;
    }
    void prepareTextToVideo();
  }

  const primaryPrepareLabel = createHubMode === "images"
    ? (preparingI2v ? "Preparing…" : "Prepare image storyboard")
    : createHubMode === "video"
      ? "Prepare video storyboard"
      : createHubMode === "script"
        ? (preparingTextToVideo ? "Preparing…" : "Prepare from script")
        : (preparingTextToVideo ? "Preparing…" : "Prepare storyboard");
  const primaryPrepareBusy = createHubMode === "images" ? preparingI2v : preparingTextToVideo;
  const aiGenerateReady = Boolean(aiGeneration?.configured);
  const aiFooterStatus = aiGenerateReady
    ? `AI ready · ${aiGeneration?.label || "backend"}`
    : aiGeneration?.providerId
      ? `AI · ${aiGeneration.label || "adapter"} needs approval`
      : "AI gated · Generate uses Export MP4";
  const generateBusy = generatingVideo || primaryPrepareBusy || saving || requestingRender || requestingGeneration;
  const generateBlockedReason = prepareBlockedReason
    || (createHubMode !== "images" && createHubMode !== "video" && !editor.title.trim()
      ? "Add a video title first."
      : createHubMode !== "images" && createHubMode !== "video" && !editor.brief.trim() && !editor.script.trim()
        ? "Add a creative brief or script first."
        : "");

  async function generateLikeOpenArt(overrides?: {
    hubMode?: CreateHubMode;
    title?: string;
    brief?: string;
    script?: string;
    durationSeconds?: number;
    aspectRatio?: string;
    visualStyle?: string;
    audience?: string;
    language?: string;
    purpose?: string;
    i2vPrompt?: string;
    v2vPrompt?: string;
  }) {
    const hub = overrides?.hubMode ?? createHubMode;
    const workingTitle = (overrides?.title ?? editor.title).trim();
    const workingScript = overrides?.script ?? editor.script;
    const workingDuration = overrides?.durationSeconds ?? editor.durationSeconds;
    const workingAspect = overrides?.aspectRatio ?? editor.aspectRatio;
    const workingStyle = overrides?.visualStyle ?? editor.visualStyle;
    const workingAudience = overrides?.audience ?? editor.audience;
    const workingLanguage = overrides?.language ?? editor.language;
    const workingPurpose = overrides?.purpose ?? editor.purpose;
    const workingI2vPrompt = overrides?.i2vPrompt ?? i2vPrompt;
    const workingV2vPrompt = overrides?.v2vPrompt ?? v2vPrompt;

    const blockReason = hub === "script"
      ? (!workingTitle ? "Add a video title first." : !(workingScript || "").trim() ? "Add a script on Create or Script, then Prepare." : "")
      : hub === "images"
        ? (!i2vImageIds.length ? "Add at least one image." : !workingI2vPrompt.trim() ? "Add a short motion / scene prompt." : "")
        : hub === "video"
          ? (!v2vSourceId ? "Add or choose a source video." : "")
          : (!workingTitle
            ? "Add a video title first."
            : !(overrides?.brief ?? editor.brief).trim() && !(workingScript || "").trim()
              ? "Add a creative brief or script first."
              : "");
    if (blockReason && !overrides) {
      setError(generateBlockedReason || blockReason);
      return;
    }
    if (blockReason) {
      setError(blockReason);
      return;
    }

    setGeneratingVideo(true);
    setError("");
    setNotice("");
    try {
      const briefForSave = (overrides?.brief ?? editor.brief).trim()
        || ((workingScript || "").trim() ? (workingScript || "").trim().slice(0, 500) : "")
        || (hub === "images" ? workingI2vPrompt.trim().slice(0, 500) : "")
        || (hub === "video" ? (workingV2vPrompt.trim() || "Video-to-video transform").slice(0, 500) : "");
      if (!workingTitle) throw new Error("Add a video title before generating.");
      if (!briefForSave) throw new Error("Add a prompt, brief, or script before generating.");

      let nextScenes = editor.scenes.map((scene) => normalizeScene(scene));
      let nextCreationMode: VideoProjectInput["creationMode"] = editor.creationMode;
      let nextScript = workingScript || editor.script;
      let nextDuration = workingDuration;
      let prepareNote = "";

      if (hub === "images") {
        setPreparingI2v(true);
        const result = await readJson(await fetch(`${projectsEndpoint}/image-to-video-prepare`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageAssetIds: i2vImageIds,
            prompt: workingI2vPrompt,
            negativePrompt: i2vNegative,
            motionDescription: i2vMotion,
            cameraMovement: i2vCamera,
            subjectPreservation: i2vSubject,
            visualConsistency: i2vConsistency,
            secondsPerImage: i2vSeconds,
            title: workingTitle,
            aspectRatio: workingAspect,
            exportResolution: editor.exportResolution,
            durationSeconds: workingDuration,
          }),
        }));
        nextScenes = (result.scenes as VideoScene[]).map((scene) => normalizeScene(scene));
        nextCreationMode = "image-to-video";
        nextScript = typeof result.script === "string" ? result.script : nextScript;
        nextDuration = Number(result.durationSeconds) || nextDuration;
        prepareNote = typeof result.disclaimer === "string" ? result.disclaimer : "Image storyboard prepared.";
        setPreparingI2v(false);
      } else if (hub === "video") {
        const result = buildVideoToVideoScenes({
          sourceVideoAssetId: v2vSourceId,
          prompt: workingV2vPrompt,
          title: workingTitle,
          startSeconds: v2vStart,
          endSeconds: v2vEnd === "" ? null : Number(v2vEnd),
          durationSeconds: v2vDuration,
          includeSourceAudio: v2vIncludeAudio,
        });
        nextScenes = result.scenes.map((scene) => normalizeScene(scene));
        nextCreationMode = result.creationMode;
        nextScript = result.script;
        nextDuration = result.durationSeconds;
        prepareNote = result.disclaimer;
      } else {
        setPreparingTextToVideo(true);
        const result = await readJson(await fetch(`${projectsEndpoint}/text-to-video-prepare`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: workingTitle,
            brief: briefForSave,
            script: nextScript,
            purpose: workingPurpose,
            audience: workingAudience,
            language: workingLanguage,
            visualStyle: workingStyle,
            aspectRatio: workingAspect,
            exportResolution: editor.exportResolution,
            durationSeconds: workingDuration,
            brandName: editor.brandingSettings.brandName,
            primaryColor: editor.brandingSettings.primaryColor,
            projectId: editor.id,
          }),
        }));
        nextScenes = (result.scenes as VideoScene[]).map((scene) => normalizeScene(scene));
        nextCreationMode = "text-to-video";
        nextScript = typeof result.script === "string" ? result.script : nextScript;
        nextDuration = Number(result.durationSeconds) || nextDuration;
        prepareNote = typeof result.disclaimer === "string" ? result.disclaimer : "Storyboard prepared.";
        const refreshed = await readJson(await fetch(`${base}/assets`, { cache: "no-store" }));
        setAssets(refreshed.assets as VideoAsset[]);
        setPreparingTextToVideo(false);
      }

      setUndoStack((stack) => [...stack.slice(-39), editor]);
      setRedoStack([]);

      const pronunciation = pronunciationText.split("\n").filter((line) => line.trim()).map((line) => {
        const [term, ...guide] = line.split("=");
        return { term: term.trim(), pronunciation: guide.join("=").trim() };
      });
      const savePayload = {
        ...editor,
        title: workingTitle,
        brief: briefForSave,
        script: nextScript,
        purpose: workingPurpose,
        audience: workingAudience,
        language: workingLanguage,
        visualStyle: workingStyle,
        aspectRatio: workingAspect,
        creationMode: nextCreationMode,
        scenes: nextScenes,
        durationSeconds: nextDuration,
        expectedUpdatedAt: editor.id ? (baselineUpdatedAtRef.current || editor.updatedAt) : undefined,
        voiceoverSettings: { ...editor.voiceoverSettings, pronunciation },
      };
      setSaving(true);
      const savedResult = await readJson(await fetch(editor.id ? `${projectsEndpoint}/${encodeURIComponent(editor.id)}` : projectsEndpoint, {
        method: editor.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(savePayload),
      }));
      const saved = savedResult.project as VideoProject;
      setProjects((current) => current.some((item) => item.id === saved.id) ? current.map((item) => item.id === saved.id ? saved : item) : [saved, ...current]);
      setEditor({
        ...saved,
        updatedAt: saved.updatedAt,
        researchClaims: (saved.researchClaims ?? []).map((claim) => ({ ...claim, sceneIndexes: claim.sceneIndexes ?? [], origin: claim.origin ?? "manual" })),
        reelCollection: saved.reelCollection ?? emptyReelCollection(),
        scenes: saved.scenes.map((scene) => normalizeScene(scene)),
      });
      baselineUpdatedAtRef.current = saved.updatedAt;
      refreshReelPackFrom(saved.reelCollection ?? emptyReelCollection(), saved.renderJobs ?? []);
      void loadVersions(saved.id);
      autosaveSkipRef.current = true;
      setAutosaveState("saved");
      setLastAutosaveAt(new Date().toLocaleTimeString());
      if (typeof window !== "undefined") {
        clearDraftFromStorage(window.localStorage, organizationId, workspaceId, saved.id);
        clearDraftFromStorage(window.localStorage, organizationId, workspaceId, null);
      }
      setSaving(false);

      if (aiGenerateReady) {
        setRequestingGeneration(true);
        const providerMax = typeof aiGeneration?.capabilities?.maxDurationSeconds === "number"
          ? aiGeneration.capabilities.maxDurationSeconds
          : 5;
        const durationSeconds = clampGenerationDurationSeconds(
          saved.scenes[0]?.durationSeconds ?? 5,
          providerMax,
        );
        const exportResolution = coerceExportResolutionForProvider(
          saved.exportResolution,
          aiGeneration?.capabilities?.resolutions,
        );
        const generationJobMode =
          hub === "images" ? "IMAGE_TO_VIDEO"
            : hub === "video" ? "VIDEO_TO_VIDEO"
              : "TEXT_TO_VIDEO";
        const genResult = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(saved.id)}/generation-jobs`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "idempotency-key": `gen-${saved.id}-all-${Date.now()}` },
          body: JSON.stringify({
            mode: generationJobMode,
            prompt: (hub === "images" && workingI2vPrompt.trim()
              ? composeImageToVideoGenerationPrompt({
                  prompt: workingI2vPrompt,
                  negativePrompt: i2vNegative,
                  motionDescription: i2vMotion,
                  cameraMovement: i2vCamera,
                  subjectPreservation: i2vSubject,
                  visualConsistency: i2vConsistency,
                })
              : briefForSave || nextScript || saved.title),
            sourceAssetIds: (hub === "images" && i2vImageIds.length
              ? i2vImageIds
              : saved.scenes.map((item) => item.assetReference).filter(Boolean)).slice(0, 12),
            aspectRatio: saved.aspectRatio,
            exportResolution,
            durationSeconds,
            sceneIndex: null,
            language: saved.language,
          }),
        }));
        const job = genResult.job as GenerationJob;
        setGenerationJobs((current) => [job, ...current]);
        if (genResult.aiGeneration) setAiGeneration(genResult.aiGeneration as VideoGenerationProviderStatus);
        setStudioNav("jobs");
        setNotice(job.status === "WAITING_FOR_PROVIDER"
          ? `${prepareNote} Project saved. AI generation request recorded — waiting for an approved provider (no fake media).`
          : `${prepareNote} Project saved. AI generation job queued.`);
        setRequestingGeneration(false);
        const usage = await readJson(await fetch(`${base}/video-usage`, { cache: "no-store" }));
        setUsageSummary(usage.summary as UsageSummary);
        return;
      }

      const preparedMissingVisual = !saved.scenes.every((scene) => scene.assetReference);
      if (preparedMissingVisual) {
        setStudioNav("storyboard");
        setNotice(`${prepareNote} Project saved. Add media to every scene, then Export MP4 — or open Jobs after fixing references.`);
        return;
      }
      if (selectedVideoMode?.localStatus === "Not implemented" && nextCreationMode === editor.creationMode) {
        setStudioNav("export");
        setNotice(`${prepareNote} Project saved. This mode is not ready for local assembly yet.`);
        return;
      }
      setRequestingRender(true);
      const renderResult = await readJson(await fetch(`${projectsEndpoint}/${encodeURIComponent(saved.id)}/render-jobs`, {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
      }));
      const renderJob = renderResult.job as VideoJob;
      setEditor((current) => ({ ...current, renderJobs: [renderJob, ...(current.renderJobs ?? [])] }));
      setProjects((current) => current.map((project) => project.id === saved.id ? { ...project, renderJobs: [renderJob, ...(project.renderJobs ?? [])] } : project));
      setStudioNav("jobs");
      setPreviewMode("storyboard");
      setNotice(renderJob.status === "QUEUED"
        ? `${prepareNote} Project saved. Conventional MP4 queued — open Jobs when ready. AI motion stays gated until approved.`
        : `${prepareNote} Project saved. ${renderJob.errorMessage || "Render request recorded."}`);
      setRequestingRender(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Generate could not complete.");
      setPreparingI2v(false);
      setPreparingTextToVideo(false);
      setSaving(false);
      setRequestingGeneration(false);
      setRequestingRender(false);
    } finally {
      setGeneratingVideo(false);
    }
  }

  async function loadQcSamples() {
    setQcLoading(true);
    try {
      const result = await readJson(await fetch(`${base}/video-qc/samples`, { cache: "no-store" }));
      const items = (result.items || []) as LayerCSampleRow[];
      setQcSamples(items);
      const first = items.find((item) => item.available) || items[0];
      if (first) {
        setQcSelectedId(first.sampleId);
        setQcChecklist((first.humanChecklist || []).map((item) => ({ ...item })));
        setQcNotes(first.persistedReview?.evidenceNotes || "");
        setQcReviewer(first.persistedReview?.reviewedBy || "");
        setQcDecision(
          first.persistedReview?.decision === "approve" || first.persistedReview?.decision === "reject"
            ? first.persistedReview.decision
            : "incomplete",
        );
      }
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Quality samples could not be loaded.");
    } finally {
      setQcLoading(false);
    }
  }

  function selectQcSample(sampleId: string) {
    const sample = qcSamples.find((item) => item.sampleId === sampleId);
    setQcSelectedId(sampleId);
    if (!sample) return;
    setQcChecklist((sample.humanChecklist || []).map((item) => ({ ...item })));
    setQcNotes(sample.persistedReview?.evidenceNotes || "");
    setQcReviewer(sample.persistedReview?.reviewedBy || "");
    setQcDecision(
      sample.persistedReview?.decision === "approve" || sample.persistedReview?.decision === "reject"
        ? sample.persistedReview.decision
        : "incomplete",
    );
  }

  async function submitLayerCReview() {
    const sample = qcSamples.find((item) => item.sampleId === qcSelectedId);
    if (!sample?.available) {
      setError("Choose an available genuine sample to review.");
      return;
    }
    setQcSubmitting(true);
    try {
      const result = await readJson(await fetch(`${base}/video-qc/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sampleId: sample.sampleId,
          categoryId: sample.categoryId,
          checklist: qcChecklist,
          evidenceNotes: qcNotes,
          reviewedBy: qcReviewer,
          requestedDecision: qcDecision,
        }),
      }));
      setNotice(String(result.notice || "Layer C review saved."));
      setError("");
      await loadQcSamples();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Layer C review could not be saved.");
    } finally {
      setQcSubmitting(false);
    }
  }

  useEffect(() => {
    if (studioNav === "qc") void loadQcSamples();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load when entering QC nav
  }, [studioNav, base]);

  useEffect(() => () => {
    if (playRafRef.current !== null) cancelAnimationFrame(playRafRef.current);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 7000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    setStudioNav("modes");
    setStudioModality("video");
    setToolsChatMode("tools");
  }, [organizationId, workspaceId]);

  return <div className="vs-root" data-studio="video">
    <a className="vs-skip" href="#vs-canvas">Skip to creative canvas</a>
    <div className="vs-shell">
      <header className="vs-topbar" role="banner">
        <div className="vs-brand">
          <div className="vs-brand-mark" aria-hidden>VS</div>
          <div>
            <div className="vs-brand-title">Video Studio</div>
            <div className="vs-brand-sub">Universal AI Studio</div>
          </div>
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: "0.78rem", fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{editor.title || "Untitled video"}</div>
          <div style={{ fontSize: "0.68rem", color: "var(--vs-mist)" }}>{selectedVideoMode?.name ?? editor.creationMode} · {editor.aspectRatio} · {editor.durationSeconds}s · {editor.id ? "Saved project" : "Unsaved draft"}</div>
        </div>
        <div className="vs-toolbar-actions">
          <PageNavActions className="vs-page-nav" />
          <button type="button" className="vs-btn" onClick={() => setStudioNav("projects")} aria-label="Open saved projects">Projects</button>
          <button type="button" className="vs-btn" onClick={() => setStudioNav("storyboard")} aria-label="Open storyboard scenes">Scenes</button>
          <button type="button" className="vs-btn vs-btn-ghost" onClick={startNew}>New</button>
          <button type="button" className="vs-btn" disabled={!undoStack.length} onClick={undoEdit}>Undo</button>
          <button type="button" className="vs-btn" disabled={!redoStack.length} onClick={redoEdit}>Redo</button>
          <button type="button" className="vs-btn" disabled={saving || Boolean(saveBlockedReason)} title={saveBlockedReason || undefined} onClick={() => void save()}>{saving ? "Saving…" : "Save"}</button>
          <button type="button" className="vs-btn vs-btn-primary" disabled={!editor.id || requestingRender || Boolean(renderBlockedReason)} title={exportStepReason || undefined} onClick={() => void requestRender()}>{requestingRender ? "Queuing…" : "Export MP4"}</button>
        </div>
      </header>

      {error ? (
        <p className="vs-alert vs-alert-error" role="alert">
          {error}
          <button type="button" className="vs-mini" style={{ marginLeft: "0.65rem" }} onClick={() => setError("")}>Dismiss</button>
        </p>
      ) : null}
      {notice ? (
        <p className="vs-alert vs-alert-ok" role="status">
          {notice}
          <button type="button" className="vs-mini" style={{ marginLeft: "0.65rem" }} onClick={() => setNotice("")}>Dismiss</button>
        </p>
      ) : null}

      <div className="vs-body" data-shell="openart">
        <nav className="vs-rail" aria-hidden="true" hidden>
          {/* App OA sidebar owns Tools/Assets/Inspire — inner duplicate rail intentionally unused */}
        </nav>

        <div className="vs-canvas" id="vs-canvas" tabIndex={-1} data-nav="stage">
          <div className="vs-canvas-main">
          <form onSubmit={(event) => void save(event)} className="vs-workspace-scroll">
            {studioNav === "modes" && (
              <section className="vs-panel vs-create-card" id="vs-create-card" aria-labelledby="vs-create-heading">
                <h2 id="vs-create-heading">Create a video</h2>
                <p className="vs-help">
                  Describe your video and choose a format. Create an editable storyboard, then export a simple MP4 from your scenes and media.
                </p>
                {/* Prompt fields first — always in the first screenful of the left Create column */}
                <div className="vs-create-prompt-block">
                  <label className={labelClass}>
                    Video title
                    <input required maxLength={120} value={editor.title} onChange={(event) => update("title", event.target.value)} className={inputClass} placeholder="e.g. Product launch reel" />
                  </label>
                  <label className={labelClass}>
                    Video type
                    <select value={createHubMode} onChange={(event) => selectCreateHubMode(event.target.value as CreateHubMode)} className={inputClass}>
                      {visibleCreateHubModes.filter((mode) => mode.id === "text" || mode.id === "images" || mode.id === "video").map((mode) => (
                        <option key={mode.id} value={mode.id}>{mode.id === "text" ? "Prompt to Video" : mode.label}</option>
                      ))}
                    </select>
                  </label>
                  {(createHubMode === "text" || createHubMode === "more" || createHubMode === "script") && (
                    <label className={labelClass}>
                      {createHubMode === "script" ? "Prompt / creative brief (optional context)" : "Prompt / creative brief"}
                      <textarea
                        required={createHubMode === "text" || createHubMode === "more" || createHubMode === "script"}
                        maxLength={5000}
                        rows={createHubMode === "script" ? 3 : 5}
                        value={editor.brief}
                        onChange={(event) => update("brief", event.target.value)}
                        className={inputClass}
                        placeholder="e.g. Prestige project in Ghaziabad — location, lifestyle tone, short scenes, clear CTA. Keep claims generic unless you supply verified facts."
                        data-create-prompt="brief"
                      />
                    </label>
                  )}
                  {createHubMode === "script" && (
                    <label className={labelClass}>
                      Full script
                      <textarea
                        required
                        maxLength={20000}
                        rows={7}
                        value={editor.script}
                        onChange={(event) => update("script", event.target.value)}
                        className={inputClass}
                        placeholder="Paste or write the full narration / scene script…"
                        data-create-prompt="script"
                      />
                    </label>
                  )}
                  {createHubMode === "images" && (
                    <>
                      <div className="vs-create-upload-block">
                        <div className="vs-create-upload-row">
                          <p className="vs-help">Selected images ({i2vImageIds.length}/8)</p>
                          <button type="button" className="vs-btn" disabled={uploading || i2vImageIds.length >= 8} onClick={() => createImageInputRef.current?.click()}>
                            {uploading ? "Uploading…" : "Upload images"}
                          </button>
                          <input
                            ref={createImageInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={uploading || i2vImageIds.length >= 8}
                            className="sr-only"
                            onChange={(event) => { void uploadCreateImages(event.currentTarget.files); event.currentTarget.value = ""; }}
                          />
                        </div>
                        <details className="vs-create-image-library">
                          <summary>Choose existing images</summary>
                          <div className="vs-lib-grid" style={{ maxHeight: "10rem", marginTop: "0.45rem" }}>
                            {imageLibraryAssets.slice(0, 24).map((asset) => (
                              <button
                                key={asset.id}
                                type="button"
                                className="vs-lib-card"
                                data-active={i2vImageIds.includes(asset.id) ? "true" : "false"}
                                onClick={() => toggleI2vImage(asset.id)}
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img alt="" className="vs-lib-thumb" src={`${base}/assets/${encodeURIComponent(asset.id)}/content`} />
                                <strong>{asset.originalName}</strong>
                              </button>
                            ))}
                            {!imageLibraryAssets.length ? <p className="vs-help">No existing images. Upload images above.</p> : null}
                          </div>
                        </details>
                      </div>
                      <label className={labelClass}>
                        Scene prompt
                        <textarea maxLength={2000} rows={3} value={i2vPrompt} onChange={(event) => setI2vPrompt(event.target.value)} className={inputClass} placeholder="Describe pacing, subject, and look…" data-create-prompt="i2v" />
                      </label>
                    </>
                  )}
                  {createHubMode === "video" && (
                    <>
                      <div className={labelClass}>
                        <span>Source video</span>
                        <div className="vs-create-source-row">
                          <select value={v2vSourceId} onChange={(event) => setV2vSourceId(event.target.value)} className={inputClass}>
                            <option value="">Choose from video library</option>
                            {videoLibraryAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}
                          </select>
                          <button type="button" className="vs-btn" disabled={uploading} onClick={() => createVideoInputRef.current?.click()}>
                            {uploading ? "Uploading…" : "Upload video"}
                          </button>
                          <input
                            ref={createVideoInputRef}
                            type="file"
                            accept="video/*"
                            disabled={uploading}
                            className="sr-only"
                            onChange={(event) => { void uploadCreateVideo(event.currentTarget.files); event.currentTarget.value = ""; }}
                          />
                        </div>
                        {!v2vSourceId ? <p className="vs-help vs-create-source-hint">Choose a source video or upload one.</p> : null}
                      </div>
                      <label className={labelClass}>
                        Transform notes
                        <textarea maxLength={2000} rows={3} value={v2vPrompt} onChange={(event) => setV2vPrompt(event.target.value)} className={inputClass} placeholder="Reframe, caption intent, brand treatment…" data-create-prompt="v2v" />
                      </label>
                    </>
                  )}
                  {createHubMode === "more" && (
                    <label className={labelClass}>
                      Advanced mode
                      <select value={editor.creationMode} onChange={(event) => update("creationMode", event.target.value as VideoProjectInput["creationMode"])} className={inputClass}>
                        {VIDEO_CREATION_MODES.map((mode) => <option key={mode.id} value={mode.id}>{mode.name}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                <div className="vs-grid vs-grid-2">
                  <label className={labelClass}>
                    Duration (seconds)
                    <input required type="number" min={10} max={1800} step={1} value={editor.durationSeconds} onChange={(event) => update("durationSeconds", Number(event.target.value))} className={inputClass} />
                  </label>
                  <label className={labelClass}>
                    Aspect ratio
                    <select value={editor.aspectRatio} onChange={(event) => update("aspectRatio", event.target.value)} className={inputClass}>
                      {["9:16", "16:9", "1:1", "4:5", "3:2"].map((ratio) => <option key={ratio}>{ratio}</option>)}
                    </select>
                  </label>
                  <label className={labelClass}>
                    Export target
                    <select value={editor.exportResolution} onChange={(event) => update("exportResolution", event.target.value)} className={inputClass}>
                      <option value="HD">HD</option>
                      <option value="FULL_HD">Full HD{aiGeneration?.configured && !aiGeneration.capabilities?.resolutions.includes("FULL_HD") ? " (AI → HD)" : ""}</option>
                      <option value="4K" disabled={Boolean(provider?.configured && !provider.capabilities?.resolutions.includes("4K"))}>4K (gated)</option>
                    </select>
                  </label>
                </div>
                <div className="vs-create-actions">
                  {createHubMode === "more" ? (
                    <p className="vs-help">
                      Advanced modes: use Media kit for PPTX / product / sequence / shorts, or Generate below with the current brief as Text-to-Video.
                      {" "}
                      <button type="button" className="vs-mini" onClick={() => setStudioNav("media")}>Open Media kit</button>
                      {" · "}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="vs-btn vs-btn-primary vs-btn-generate"
                    disabled={primaryPrepareBusy || Boolean(prepareBlockedReason) || generatingVideo || createHubMode === "more"}
                    title={createHubMode === "more" ? "Choose one of the standard creation modes first" : (prepareBlockedReason || undefined)}
                    onClick={() => void runPrimaryPrepare()}
                  >
                    {primaryPrepareBusy ? "Preparing…" : primaryPrepareLabel || "Prepare storyboard"}
                  </button>
                  {((createHubMode === "video" && !v2vSourceId) || (createHubMode === "images" && !i2vImageIds.length))
                    ? null
                    : <p className="vs-help">
                      {createHubMode === "more"
                        ? "Choose Text, Script, Images, or Video to prepare a storyboard."
                        : prepareBlockedReason || "After the storyboard is ready, use Save and Export in the header."}
                    </p>}
                </div>
              </section>
            )}

            {studioNav === "chat" && (
              <section className="vs-panel vs-director-chat" id="vs-director-chat" aria-labelledby="vs-chat-heading">
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem", alignItems: "center" }}>
                  <div>
                    <h2 id="vs-chat-heading">Director chat</h2>
                    <p className="vs-help">Ask for a video — I ask duration, aspect, style, and mode, then Generate. Local interview only; generative chat models stay gated.</p>
                  </div>
                  <button type="button" className="vs-mini" onClick={resetDirectorChat}>New brief</button>
                </div>
                <div className="vs-chat-log" role="log" aria-live="polite">
                  {chatLog.map((entry, index) => (
                    <div key={`${entry.role}-${index}`} className="vs-chat-bubble" data-role={entry.role}>
                      <strong>{entry.role === "user" ? "You" : "Director"}</strong>
                      <p>{entry.text}</p>
                    </div>
                  ))}
                </div>
                {(() => {
                  const lastChoices = [...chatLog].reverse().find((entry) => entry.role === "system" && entry.choices?.length)?.choices
                    || (directorPhase === "idle" ? DIRECTOR_STARTER_CHIPS : undefined);
                  if (!lastChoices?.length) return null;
                  return (
                    <div className="vs-chat-choices" role="group" aria-label="Quick replies">
                      {lastChoices.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          className="vs-mini"
                          disabled={directorGenerating || generatingVideo}
                          onClick={() => routeChatPrompt(chip)}
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  );
                })()}
                {directorSlots.topic ? (
                  <p className="vs-help" style={{ marginTop: "0.55rem" }}>
                    Brief: {directorSlots.title || "Untitled"}
                    {directorSlots.durationSeconds ? ` · ${directorSlots.durationSeconds}s` : ""}
                    {directorSlots.aspectRatio ? ` · ${directorSlots.aspectRatio}` : ""}
                    {directorSlots.visualStyle ? ` · ${directorSlots.visualStyle}` : ""}
                    {directorPhase === "ready" ? " · ready to generate" : ""}
                  </p>
                ) : null}
                <label className={labelClass} style={{ marginTop: "0.65rem" }}>
                  Your reply
                  <textarea
                    rows={3}
                    maxLength={4000}
                    value={chatPrompt}
                    onChange={(event) => setChatPrompt(event.target.value)}
                    className={inputClass}
                    placeholder="e.g. Make a real estate tour, 60 seconds, vertical…"
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && !event.shiftKey) {
                        event.preventDefault();
                        if (chatPrompt.trim()) routeChatPrompt(chatPrompt);
                      }
                    }}
                  />
                </label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem", marginTop: "0.55rem" }}>
                  <button
                    type="button"
                    className="vs-btn vs-btn-primary"
                    disabled={!chatPrompt.trim() || directorGenerating || generatingVideo}
                    onClick={() => routeChatPrompt(chatPrompt)}
                  >
                    {directorGenerating || generatingVideo ? "Working…" : "Send"}
                  </button>
                  {directorPhase === "ready" ? (
                    <button
                      type="button"
                      className="vs-btn vs-btn-generate"
                      disabled={directorGenerating || generatingVideo}
                      onClick={() => routeChatPrompt("Yes, generate")}
                    >
                      Generate video
                    </button>
                  ) : null}
                </div>
              </section>
            )}

            {studioNav === "templates" && (
              <section className="vs-panel" aria-labelledby="vs-templates-heading">
                <h2 id="vs-templates-heading">Templates</h2>
                <p className="vs-help">Original Universal AI Studio starters — pick one to seed Create, then Prepare → Save → Export.</p>
                <div className="vs-template-chips" role="tablist" aria-label="Template categories">
                  {STUDIO_TEMPLATE_CATEGORIES.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      className="vs-btn"
                      role="tab"
                      aria-selected={templateCategoryId === category.id}
                      style={templateCategoryId === category.id ? { borderColor: "rgba(20, 184, 166, 0.55)", background: "rgba(20, 184, 166, 0.12)" } : undefined}
                      onClick={() => setTemplateCategoryId(category.id)}
                    >
                      {category.label}
                    </button>
                  ))}
                </div>
                <p className="vs-help">{STUDIO_TEMPLATE_CATEGORIES.find((item) => item.id === templateCategoryId)?.description}</p>
                <div className="vs-template-grid" style={{ marginTop: "0.75rem" }}>
                  {templatesForCategory(templateCategoryId).map((template) => (
                    <button key={template.id} type="button" className="vs-template-card" onClick={() => applyStudioTemplate(template)}>
                      <div className="vs-template-thumb" style={{ background: `linear-gradient(135deg, ${template.accent}, #0f172a)` }}>{template.modality.toUpperCase()}</div>
                      <strong>{template.title}</strong>
                      <p className="vs-help">{template.blurb}</p>
                    </button>
                  ))}
                </div>
                {!templatesForCategory(templateCategoryId).length ? <p className="vs-help" style={{ marginTop: "0.75rem" }}>No templates in this category yet.</p> : null}
              </section>
            )}

            {studioNav === "projects" && (
              <section className="vs-panel" aria-labelledby="vs-projects-heading">
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "0.5rem", alignItems: "center" }}>
                  <div>
                    <h2 id="vs-projects-heading">Director Projects</h2>
                    <p className="vs-help">Complete library of your saved video projects.</p>
                  </div>
                  <button type="button" className="vs-btn vs-btn-primary" onClick={() => { startNew(); setStudioNav("modes"); setStudioModality("video"); }}>
                    + Create New
                  </button>
                </div>
                <div className="vs-projects-grid" style={{ marginTop: "0.85rem" }}>
                  {STUDIO_TEMPLATES.slice(0, 4).map((template) => (
                    <article key={`ex-${template.id}`} className="vs-scene-card">
                      <div className="vs-template-thumb" style={{ background: `linear-gradient(135deg, ${template.accent}, #0f172a)`, borderRadius: 8, marginBottom: "0.45rem" }}>Example</div>
                      <strong>{template.title}</strong>
                      <p className="vs-help">{template.blurb}</p>
                      <button type="button" className="vs-mini" style={{ marginTop: "0.35rem" }} onClick={() => applyStudioTemplate(template)}>Use example</button>
                    </article>
                  ))}
                  {projects.map((project) => (
                    <article key={project.id} className="vs-scene-card">
                      <strong>{project.title}</strong>
                      <p className="vs-help">{project.durationSeconds}s · {project.aspectRatio} · {project.creationMode}</p>
                      <div className="vs-scene-actions" style={{ marginTop: "0.35rem" }}>
                        <button type="button" className="vs-mini" onClick={() => { edit(project); setStudioNav("modes"); setToolsChatMode("tools"); setPreviewMode("storyboard"); }}>Open</button>
                        <button type="button" className="vs-mini vs-mini-danger" onClick={() => void remove(project)}>Delete</button>
                      </div>
                    </article>
                  ))}
                </div>
                {!loading && !projects.length ? <p className="vs-help" style={{ marginTop: "0.75rem" }}>No saved projects yet — Create New or use an example.</p> : null}
              </section>
            )}

            {studioNav === "brand" && (
              <section className="vs-panel" aria-labelledby="vs-brand-heading">
                <h2 id="vs-brand-heading">Brand kit</h2>
                <p className="vs-help">Bring your brand into every conventional export. Logo and color apply via FFmpeg branding.</p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.65rem" }}>
                  <select value={selectedBrandId} onChange={(event) => setSelectedBrandId(event.target.value)} className={inputClass} style={{ minWidth: "12rem" }}>
                    <option value="">Choose workspace brand</option>
                    {brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}
                  </select>
                  <button type="button" className="vs-btn" onClick={applyBrand}>Apply brand kit</button>
                </div>
                <div className="vs-brand-grid">
                  <div className="vs-brand-tile">
                    <strong>Add logo</strong>
                    <p className="vs-help">Upload or pick below</p>
                    <select value={editor.brandingSettings.logoReference} onChange={(event) => update("brandingSettings", { ...editor.brandingSettings, enabled: true, logoReference: event.target.value })} className={inputClass} style={{ marginTop: "0.45rem" }}>
                      <option value="">No logo</option>
                      {imageLibraryAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}
                    </select>
                  </div>
                  <div className="vs-brand-tile">
                    <strong>Add color palette</strong>
                    <input type="color" value={editor.brandingSettings.primaryColor} onChange={(event) => update("brandingSettings", { ...editor.brandingSettings, enabled: true, primaryColor: event.target.value })} className={inputClass} style={{ marginTop: "0.45rem", height: "2.5rem" }} />
                  </div>
                  <div className="vs-brand-tile">
                    <strong>Add typography</strong>
                    <select value={editor.subtitleSettings.style} onChange={(event) => update("subtitleSettings", { ...editor.subtitleSettings, style: event.target.value })} className={inputClass} style={{ marginTop: "0.45rem" }}>
                      <option>Clean</option>
                      <option>Bold</option>
                      <option>Minimal</option>
                    </select>
                  </div>
                  <div className="vs-brand-tile">
                    <strong>Add brand assets</strong>
                    <p className="vs-help">Use Libraries → Images</p>
                    <button type="button" className="vs-mini" style={{ marginTop: "0.45rem" }} onClick={() => { setStudioNav("libraries"); setLibraryTab("images"); }}>Open Images</button>
                  </div>
                  <div className="vs-brand-tile">
                    <strong>Add style references</strong>
                    <input maxLength={120} value={editor.visualStyle} onChange={(event) => update("visualStyle", event.target.value)} className={inputClass} style={{ marginTop: "0.45rem" }} placeholder="Visual style" />
                  </div>
                  <div className="vs-brand-tile">
                    <strong>Add brand rules</strong>
                    <input maxLength={120} value={editor.brandingSettings.brandName} onChange={(event) => update("brandingSettings", { ...editor.brandingSettings, enabled: true, brandName: event.target.value })} className={inputClass} style={{ marginTop: "0.45rem" }} placeholder="Brand name" />
                    <input maxLength={200} value={editor.audience} onChange={(event) => update("audience", event.target.value)} className={inputClass} style={{ marginTop: "0.35rem" }} placeholder="Audience / rules" />
                  </div>
                </div>
              </section>
            )}

            {studioNav === "libraries" && (
              <section className="vs-panel" aria-labelledby="vs-libraries-heading">
                <h2 id="vs-libraries-heading">{VIDEO_PRODUCT_FOCUS ? "Media for video" : "Production libraries"}</h2>
                <p className="vs-help">
                  {VIDEO_PRODUCT_FOCUS
                    ? "Upload images, reference clips, or optional music for Create → Generate."
                    : "Pick assets for Create. Avatars use still/PiP overlays; lip-sync and TTS stay gated."}
                </p>
                <div className="vs-lib-tabs" role="tablist" aria-label="Library type">
                  {visibleLibraryTabs.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className="vs-btn"
                      role="tab"
                      aria-selected={libraryTab === id}
                      data-active={libraryTab === id ? "true" : undefined}
                      style={libraryTab === id ? { borderColor: "rgba(20, 184, 166, 0.55)", background: "rgba(20, 184, 166, 0.12)" } : undefined}
                      onClick={() => setLibraryTab(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {libraryTab === "avatars" && (
                  <>
                    <p className="vs-help">Curated presenters + workspace portraits. Consent required for likeness.</p>
                    <label className="flex items-center gap-2 text-sm" style={{ margin: "0.55rem 0" }}>
                      <input
                        type="checkbox"
                        checked={Boolean(editor.presenterSettings.referencePacks?.likenessConsent?.granted)}
                        onChange={(event) => {
                          const packs = editor.presenterSettings.referencePacks || emptyReferencePacks();
                          update("presenterSettings", {
                            ...editor.presenterSettings,
                            referencePacks: {
                              ...packs,
                              likenessConsent: {
                                granted: event.target.checked,
                                notes: packs.likenessConsent?.notes || "User granted likeness/voice consent in Video Studio.",
                                grantedAt: event.target.checked ? new Date().toISOString() : null,
                              },
                            },
                          });
                        }}
                      />
                      Likeness / voice consent granted
                    </label>
                    <div className="vs-lib-grid">
                      {AVATAR_CATALOG.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className="vs-lib-card"
                          data-active={selectedAvatarId === entry.id ? "true" : "false"}
                          onClick={() => applyAvatarCatalog(entry)}
                        >
                          <div className="vs-lib-thumb vs-lib-thumb-ph" aria-hidden>{entry.name.slice(0, 1)}</div>
                          <strong>{entry.name}</strong>
                          <p className="vs-help">{entry.role} · {entry.style}</p>
                        </button>
                      ))}
                    </div>
                    <p className="vs-help" style={{ marginTop: "0.85rem" }}>Attach a portrait for PiP overlay</p>
                    <div className="vs-lib-grid" style={{ maxHeight: "12rem" }}>
                      {avatarPortraitAssets.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          className="vs-lib-card"
                          onClick={() => {
                            const entry = AVATAR_CATALOG.find((item) => item.id === selectedAvatarId) || AVATAR_CATALOG[AVATAR_CATALOG.length - 1];
                            applyAvatarCatalog(entry, asset.id);
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img alt="" className="vs-lib-thumb" src={`${base}/assets/${encodeURIComponent(asset.id)}/content`} />
                          <strong>{asset.originalName}</strong>
                        </button>
                      ))}
                    </div>
                    <label className="vs-btn" style={{ display: "inline-block", marginTop: "0.75rem", cursor: "pointer" }}>
                      {uploading ? "Uploading…" : "Upload portrait"}
                      <input type="file" accept="image/*" disabled={uploading} className="sr-only" onChange={(event) => { void uploadAsset(event.currentTarget.files?.[0], { addToProductionKit: true }); event.currentTarget.value = ""; }} />
                    </label>
                  </>
                )}

                {libraryTab === "images" && (
                  <>
                    <p className="vs-help">Workspace stills for Images-to-Video and sequences.</p>
                    <label className="vs-btn" style={{ display: "inline-block", marginBottom: "0.65rem", cursor: "pointer" }}>
                      {uploading ? "Uploading…" : "Upload image"}
                      <input type="file" accept="image/*" disabled={uploading} className="sr-only" onChange={(event) => { void uploadAsset(event.currentTarget.files?.[0], { addToProductionKit: true }); event.currentTarget.value = ""; }} />
                    </label>
                    <div className="vs-lib-grid">
                      {imageLibraryAssets.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          className="vs-lib-card"
                          data-active={i2vImageIds.includes(asset.id) ? "true" : "false"}
                          onClick={() => assignLibraryImageToI2v(asset.id)}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img alt="" className="vs-lib-thumb" src={`${base}/assets/${encodeURIComponent(asset.id)}/content`} />
                          <strong>{asset.originalName}</strong>
                          <p className="vs-help">Use in Images → Video</p>
                        </button>
                      ))}
                    </div>
                    {!imageLibraryAssets.length ? <p className="vs-help">No images in this workspace yet.</p> : null}
                  </>
                )}

                {libraryTab === "voices" && (
                  <>
                    <p className="vs-help">Voice presets set delivery preferences. Recorded clips mix into FFmpeg export. TTS is unavailable.</p>
                    <div className="vs-lib-grid">
                      {VOICE_CATALOG.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          className="vs-lib-card"
                          data-active={selectedVoicePresetId === entry.id ? "true" : "false"}
                          onClick={() => applyVoicePreset(entry)}
                        >
                          <div className="vs-lib-thumb vs-lib-thumb-ph" aria-hidden>VO</div>
                          <strong>{entry.name}</strong>
                          <p className="vs-help">{entry.language} · TTS gated</p>
                        </button>
                      ))}
                    </div>
                    <p className="vs-help" style={{ marginTop: "0.85rem" }}>Recorded speech / music</p>
                    <label className="vs-btn" style={{ display: "inline-block", marginBottom: "0.65rem", cursor: "pointer" }}>
                      {uploading ? "Uploading…" : "Upload audio"}
                      <input type="file" accept="audio/*" disabled={uploading} className="sr-only" onChange={(event) => { void uploadAsset(event.currentTarget.files?.[0]); event.currentTarget.value = ""; }} />
                    </label>
                    <div className="vs-lib-grid">
                      {voiceLibraryAssets.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          className="vs-lib-card"
                          onClick={() => assignVoiceAssetToScenes(asset.id)}
                        >
                          <div className="vs-lib-thumb vs-lib-thumb-ph" aria-hidden>AUD</div>
                          <strong>{asset.originalName}</strong>
                          <p className="vs-help">Assign to scenes</p>
                        </button>
                      ))}
                    </div>
                    {!voiceLibraryAssets.length ? <p className="vs-help">No audio files yet — upload a voiceover clip.</p> : null}
                  </>
                )}

                {libraryTab === "videos" && (
                  <>
                    <p className="vs-help">Source clips for Video-to-Video and clip assembly.</p>
                    <label className="vs-btn" style={{ display: "inline-block", marginBottom: "0.65rem", cursor: "pointer" }}>
                      {uploading ? "Uploading…" : "Upload video"}
                      <input type="file" accept="video/*" disabled={uploading} className="sr-only" onChange={(event) => { void uploadAsset(event.currentTarget.files?.[0], { addToProductionKit: true }); event.currentTarget.value = ""; }} />
                    </label>
                    <div className="vs-lib-grid">
                      {videoLibraryAssets.map((asset) => (
                        <button
                          key={asset.id}
                          type="button"
                          className="vs-lib-card"
                          data-active={v2vSourceId === asset.id ? "true" : "false"}
                          onClick={() => assignLibraryVideoToV2v(asset.id)}
                        >
                          <div className="vs-lib-thumb vs-lib-thumb-ph" aria-hidden>VID</div>
                          <strong>{asset.originalName}</strong>
                          <p className="vs-help">Use in Video → Video</p>
                        </button>
                      ))}
                    </div>
                    {!videoLibraryAssets.length ? <p className="vs-help">No videos in this workspace yet.</p> : null}
                  </>
                )}
              </section>
            )}

            {!VIDEO_PRODUCT_FOCUS && studioModality === "image" && studioNav === "libraries" && (
              <section className="vs-panel">
                <h2>Image tools</h2>
                <p className="vs-help">Upload and assign stills for Images-to-Video. Generative Create / Variations / Expand / Upscale stay gated until an image provider is approved.</p>
                <div className="vs-hub-modes">
                  <button type="button" className="vs-hub-mode" onClick={() => { setStudioNav("libraries"); setLibraryTab("images"); setNotice("Upload or pick stills, then Create → Images to Video → Generate."); }}>
                    <strong>Library &amp; upload</strong>
                    <span>Add stills for Images-to-Video</span>
                  </button>
                  <button type="button" className="vs-hub-mode" onClick={() => { selectCreateHubMode("images"); setStudioModality("video"); setStudioNav("modes"); setNotice("Images to Video — select stills, add a prompt, then Generate."); }}>
                    <strong>Images to Video</strong>
                    <span>Build a video from library stills</span>
                  </button>
                  {[
                    ["Create Image (AI)", "Text-to-image gated"],
                    ["Variations (AI)", "AI variations gated"],
                    ["Expand / Upscale (AI)", "Outpaint & upscale gated"],
                  ].map(([title, hint]) => (
                    <button key={title} type="button" className="vs-hub-mode" onClick={() => setNotice(`${title}: ${hint}. Use Creative Studio when a local image provider is configured.`)}>
                      <strong>{title}</strong>
                      <span>{hint}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {!VIDEO_PRODUCT_FOCUS && studioModality === "audio" && studioNav === "libraries" && (
              <section className="vs-panel">
                <h2>Audio tools</h2>
                <p className="vs-help">Voice library + uploads mix into FFmpeg. TTS / clone / generative music gated.</p>
                <div className="vs-hub-modes">
                  {[
                    ["Create voice-over", "Upload VO or pick Voices library"],
                    ["Create Music", "Upload music track for export mix"],
                    ["Create Sound Effects", "Upload SFX into library"],
                    ["Voice Clone", "UI ready — model gated"],
                    ["Voice Changer", "UI ready — model gated"],
                  ].map(([title, hint]) => (
                    <button key={title} type="button" className="vs-hub-mode" onClick={() => { setStudioNav("libraries"); setLibraryTab("voices"); setNotice(`${title}: ${hint}`); }}>
                      <strong>{title}</strong>
                      <span>{hint}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {!VIDEO_PRODUCT_FOCUS && studioModality === "character" && studioNav === "libraries" && (
              <section className="vs-panel">
                <h2>Character tools</h2>
                <p className="vs-help">Create/browse presenters. Talking Video / Motion Sync AI stay gated; still PiP works.</p>
                <div className="vs-hub-modes">
                  {[
                    ["Create Character", "Pick avatar + consent in Libraries → Avatars"],
                    ["Browse Library", "Curated presenters + portraits"],
                    ["Character Image", "Attach portrait for PiP"],
                    ["Character Video", "Use portrait in Images/Video path"],
                    ["Talking Video", "Lip-sync gated"],
                    ["Motion Sync", "Motion model gated"],
                  ].map(([title, hint]) => (
                    <button key={title} type="button" className="vs-hub-mode" onClick={() => { setStudioNav("libraries"); setLibraryTab("avatars"); setNotice(`${title}: ${hint}`); }}>
                      <strong>{title}</strong>
                      <span>{hint}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {!VIDEO_PRODUCT_FOCUS && studioModality === "world" && studioNav === "libraries" && (
              <section className="vs-panel">
                <h2>World tools</h2>
                <p className="vs-help">Environment plates and notes. Immersive 3D / cast AI gated.</p>
                <div className="vs-hub-modes">
                  {[
                    ["Create World", "Name an environment + upload a plate"],
                    ["Browse Library", "Use Images as world plates"],
                    ["3D World Cam", "Camera notes only — 3D gen gated"],
                    ["Cast in Scene", "Pair Character + plate into Video"],
                  ].map(([title, hint]) => (
                    <button key={title} type="button" className="vs-hub-mode" onClick={() => {
                      if (title === "Cast in Scene") {
                        setStudioNav("libraries");
                        setLibraryTab("avatars");
                        setNotice("Pick a character, then a plate in Images, then Prepare Video.");
                      } else {
                        setStudioNav("libraries");
                        setLibraryTab("images");
                        setNotice(`${title}: ${hint}`);
                      }
                    }}>
                      <strong>{title}</strong>
                      <span>{hint}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {studioNav === "media" && (
              <>
              <section className="vs-panel" aria-labelledby="vs-media-kit-heading">
                <h2 id="vs-media-kit-heading">Media library → production kit</h2>
                <p className="vs-help">Upload and assign assets. For Text-to-Video, prefer Create → Prepare storyboard.</p>
                <div className="vs-grid vs-grid-2">
                  <label className={labelClass}>Search library<input value={librarySearch} onChange={(event) => setLibrarySearch(event.target.value)} className={inputClass} placeholder="Filter by filename, description, tags" /></label>
                  <label className={labelClass}>Kind<select value={libraryKind} onChange={(event) => setLibraryKind(event.target.value as typeof libraryKind)} className={inputClass}><option value="all">All</option><option value="image">Images</option><option value="video">Videos</option><option value="audio">Audio</option></select></label>
                  <label className={labelClass}>Sort<select value={librarySort} onChange={(event) => setLibrarySort(event.target.value as typeof librarySort)} className={inputClass}><option value="created_desc">Newest</option><option value="created_asc">Oldest</option><option value="name_asc">Name A–Z</option><option value="name_desc">Name Z–A</option><option value="size_desc">Largest</option><option value="size_asc">Smallest</option></select></label>
                  <label className={labelClass}>Quality preference<select value={getProductionKit().qualityPreference || "BEST_AVAILABLE"} onChange={(event) => setProductionKit({ ...getProductionKit(), qualityPreference: event.target.value as QualityPreferenceId })} className={inputClass}>{QUALITY_TIERS.map((tier) => <option key={tier.id} value={tier.id}>{tier.label}</option>)}</select></label>
                  <label className={labelClass}>Upload into library + kit<input type="file" accept="image/*,video/*,audio/*" disabled={uploading} onChange={(event) => void uploadAsset(event.target.files?.[0], { addToProductionKit: true })} className={inputClass} /></label>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-2" style={{ maxHeight: "14rem", overflow: "auto" }}>
                  {filteredLibraryAssets.slice(0, 40).map((asset) => {
                    const selected = getProductionKit().selected.find((item) => item.assetId === asset.id);
                    return (
                      <label key={asset.id} className="flex items-start gap-2 rounded-lg border border-slate-200 p-2 text-xs">
                        <input type="checkbox" checked={Boolean(selected)} onChange={() => toggleLibraryAsset(asset)} />
                        {asset.mimeType.startsWith("image/") ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img alt="" src={`${base}/assets/${encodeURIComponent(asset.id)}/content`} style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 4 }} />
                        ) : (
                          <span className="vs-help" style={{ width: 40, textAlign: "center" }}>{asset.mimeType.startsWith("video/") ? "VID" : asset.mimeType.startsWith("audio/") ? "AUD" : "FILE"}</span>
                        )}
                        <span className="min-w-0 flex-1">
                          <button type="button" className="vs-mini" onClick={() => setPreviewAssetId(asset.id)}>{asset.originalName}</button>
                          <div className="vs-help">{asset.mimeType} · {Math.round(asset.sizeBytes / 1024)} KB</div>
                          {selected ? (
                            <>
                              <select value={selected.role} onChange={(event) => updateSelectedMediaRole(asset.id, event.target.value as MediaAssetRole)} className={inputClass} style={{ marginTop: "0.35rem" }}>
                                {MEDIA_ASSET_ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                              </select>
                              <input
                                value={selected.manualDescription || ""}
                                onChange={(event) => updateSelectedMediaDescription(asset.id, event.target.value)}
                                className={inputClass}
                                style={{ marginTop: "0.35rem" }}
                                placeholder="Manual description / correction"
                              />
                              <button type="button" className="vs-mini" style={{ marginTop: "0.35rem" }} onClick={() => toggleLibraryAsset(asset)}>Remove from kit</button>
                            </>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
                {previewAssetId ? (
                  <div className="mt-3">
                    <p className="vs-help">Preview (authenticated library content)</p>
                    {assets.find((asset) => asset.id === previewAssetId)?.mimeType.startsWith("image/") ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img alt="Library preview" src={`${base}/assets/${encodeURIComponent(previewAssetId)}/content`} style={{ maxHeight: 160, maxWidth: "100%" }} />
                    ) : assets.find((asset) => asset.id === previewAssetId)?.mimeType.startsWith("video/") ? (
                      <video controls preload="metadata" src={`${base}/assets/${encodeURIComponent(previewAssetId)}/content`} style={{ maxHeight: 160, maxWidth: "100%" }} />
                    ) : assets.find((asset) => asset.id === previewAssetId)?.mimeType.startsWith("audio/") ? (
                      <audio controls src={`${base}/assets/${encodeURIComponent(previewAssetId)}/content`} />
                    ) : <p className="vs-help">Preview not available for this MIME type.</p>}
                  </div>
                ) : null}
                {getProductionKit().selected.length > 0 && editor.scenes.length > 0 ? (
                  <div className="mt-3">
                    <p className="vs-help">Assign selected assets to scenes (toggle)</p>
                    {getProductionKit().selected.map((item) => (
                      <div key={item.assetId} className="vs-help" style={{ marginTop: "0.35rem" }}>
                        <strong>{assets.find((asset) => asset.id === item.assetId)?.originalName || item.assetId.slice(0, 8)}</strong>
                        <div className="flex flex-wrap gap-1" style={{ marginTop: "0.25rem" }}>
                          {editor.scenes.map((scene, sceneIndex) => (
                            <button key={`${item.assetId}-${sceneIndex}`} type="button" className="vs-mini" data-active={(item.sceneIndexes || []).includes(sceneIndex) || undefined} onClick={() => assignMediaToScene(item.assetId, sceneIndex)}>
                              {sceneIndex + 1}:{scene.title.slice(0, 16)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
                <div className="vs-toolbar-actions" style={{ marginTop: "0.75rem" }}>
                  <button type="button" className="vs-btn" disabled={analyzingMedia || !getProductionKit().selected.length} onClick={() => void analyzeSelectedMedia()}>{analyzingMedia ? "Analyzing…" : "Analyze media"}</button>
                  <button type="button" className="vs-btn" disabled={enhancingPrompt} onClick={() => void improvePromptDraft()}>{enhancingPrompt ? "Drafting…" : "Improve my prompt"}</button>
                  <button type="button" className="vs-btn" disabled={!getProductionKit().selected.length || !editor.scenes.length} onClick={applyKitToScenes}>Apply kit → scenes</button>
                  <button type="button" className="vs-btn" disabled={!editor.scenes.length} onClick={seedSceneCaptions}>Seed captions from narration</button>
                  <label className="vs-help flex items-center gap-2">
                    <input type="checkbox" checked={preferLocalPromptProvider} onChange={(event) => setPreferLocalPromptProvider(event.target.checked)} />
                    Prefer local Ollama (if configured)
                  </label>
                </div>
                <p className="vs-help" style={{ marginTop: "0.5rem" }}>
                  Conventional readiness: {productionReadiness.canConventionalExport ? "exportable" : `${productionReadiness.missingVisual} missing visual(s)`}
                  {" · "}finished {productionReadiness.finishedDurationSeconds}s
                  {" · "}voice {productionReadiness.withVoice}/{productionReadiness.sceneCount}
                  {" · "}captions {productionReadiness.withCaptions}/{productionReadiness.sceneCount}
                  {productionReadiness.usesOverlappingXfade ? " · xfade overlaps" : ""}
                </p>
                <p className="vs-help">Default drafts are structured templates — not AI-generated. Local Ollama polish runs only when configured; paid cloud text APIs are never called here.</p>
                {getProductionKit().understanding ? (
                  <div className="vs-alert vs-alert-ok" role="status" style={{ marginTop: "0.75rem" }}>
                    <strong>Media understanding</strong>
                    <div className="vs-help">{getProductionKit().understanding?.honesty}</div>
                    <ul className="vs-help" style={{ paddingLeft: "1.1rem" }}>
                      {(getProductionKit().understanding?.items || []).slice(0, 6).map((item) => (
                        <li key={item.assetId}>{item.originalName}: {item.mainSubjects.join(", ")}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {activePromptDraft ? (
                  <div className="vs-grid vs-grid-2" style={{ marginTop: "0.75rem" }}>
                    <label className={labelClass}>Original<textarea rows={5} value={activePromptDraft.originalPrompt} onChange={(event) => updateActivePromptDraft({ originalPrompt: event.target.value })} className={inputClass} /></label>
                    <label className={labelClass}>Improved professional<textarea rows={5} value={activePromptDraft.improvedProfessional} onChange={(event) => updateActivePromptDraft({ improvedProfessional: event.target.value })} className={inputClass} /></label>
                    <label className={labelClass}>Cinematic<textarea rows={4} value={activePromptDraft.cinematic} onChange={(event) => updateActivePromptDraft({ cinematic: event.target.value })} className={inputClass} /></label>
                    <label className={labelClass}>Maximum quality<textarea rows={4} value={activePromptDraft.maximumQuality} onChange={(event) => updateActivePromptDraft({ maximumQuality: event.target.value })} className={inputClass} /></label>
                    <label className={labelClass}>Camera / motion<textarea rows={3} value={`${activePromptDraft.cameraInstructions}\n${activePromptDraft.motionInstructions}`} readOnly className={inputClass} /></label>
                    <label className={labelClass}>Lighting / subject consistency<textarea rows={3} value={`${activePromptDraft.lightingComposition}\n${activePromptDraft.subjectConsistency}`} readOnly className={inputClass} /></label>
                    <label className={labelClass} style={{ gridColumn: "1 / -1" }}>Negative prompt (when supported)<textarea rows={2} value={activePromptDraft.negativePrompt} onChange={(event) => updateActivePromptDraft({ negativePrompt: event.target.value })} className={inputClass} /></label>
                    <label className={labelClass} style={{ gridColumn: "1 / -1" }}>Audio / narration suggestions<textarea rows={2} value={activePromptDraft.audioNarrationSuggestions} onChange={(event) => updateActivePromptDraft({ audioNarrationSuggestions: event.target.value })} className={inputClass} /></label>
                    <p className="vs-help" style={{ gridColumn: "1 / -1" }}>
                      Source: <strong>{activePromptDraft.enhancementSource || "structured-template"}</strong>
                      {" · "}{activePromptDraft.honestyNotice || "Structured draft — not AI-generated unless local Ollama polished it."}
                    </p>
                  </div>
                ) : null}
                {(getProductionKit().promptVersions || []).length > 0 ? (
                  <div className="mt-3">
                    <p className="vs-help">Prompt versions (compare / restore)</p>
                    <div className="flex flex-wrap gap-1">
                      {(getProductionKit().promptVersions || []).slice().reverse().map((version) => (
                        <button
                          key={version.id}
                          type="button"
                          className="vs-mini"
                          data-active={activePromptDraft?.id === version.id || undefined}
                          onClick={() => restorePromptVersion(version)}
                        >
                          {version.label} · {version.enhancementSource || "structured-template"}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </section>
              <section className="vs-panel">
                <h2>Production type</h2>
                <p className="vs-help">Eight active professional categories (animation deferred). Selecting a type guides the planner — it does not invent AI capabilities.</p>
                <div className="vs-grid vs-grid-2">
                  {VIDEO_PRODUCTION_CATEGORIES.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      className="vs-mode-card"
                      data-active={productionCategoryId === category.id}
                      data-deferred={category.status === "deferred" || undefined}
                      onClick={() => {
                        if (category.status === "deferred") {
                          setNotice("Animation is DEFERRED — templates remain available, but generative jobs for this category are rejected.");
                        }
                        setProductionCategoryId(category.id);
                        setEditor((current) => ({
                          ...current,
                          videoType: category.name,
                          creationMode: (category.defaultModes[0] as Editor["creationMode"]) || current.creationMode,
                          presenterSettings: {
                            ...current.presenterSettings,
                            productionCategoryId: category.id,
                            referencePacks: current.presenterSettings.referencePacks || emptyReferencePacks(),
                            categoryPanelSettings: current.presenterSettings.categoryPanelSettings || { ...EMPTY_CATEGORY_PANEL_SETTINGS },
                          },
                        }));
                      }}
                    >
                      <h3>{category.name}{category.status === "deferred" ? " · DEFERRED" : ""}</h3>
                      <p>{category.status === "deferred" ? "Preserved but out of active professional completion scope. " : ""}{category.description}</p>
                    </button>
                  ))}
                </div>
                <section className="vs-panel" style={{ marginTop: "0.85rem" }}>
                  <h3>Category settings &amp; reference packs</h3>
                  <p className="vs-help">Persisted on save with the project. Job routing uses the category id and rejects unsupported generative combinations.</p>
                  {(productionCategoryId === "marketing-advertising" || productionCategoryId === "social-creator") && (
                    <div className="vs-grid vs-grid-2">
                      <label className={labelClass}>Hook line<input className={inputClass} maxLength={280} value={getCategoryPanelSettings().hookLine} onChange={(e) => patchCategoryPanelSettings({ hookLine: e.target.value })} /></label>
                      <label className={labelClass}>Call to action<input className={inputClass} maxLength={280} value={getCategoryPanelSettings().callToAction} onChange={(e) => patchCategoryPanelSettings({ callToAction: e.target.value })} /></label>
                      <label className={labelClass}>Campaign objective<input className={inputClass} maxLength={500} value={getCategoryPanelSettings().campaignObjective} onChange={(e) => patchCategoryPanelSettings({ campaignObjective: e.target.value })} /></label>
                      <label className={labelClass}>Target platform<input className={inputClass} maxLength={120} value={getCategoryPanelSettings().targetPlatform} onChange={(e) => patchCategoryPanelSettings({ targetPlatform: e.target.value })} /></label>
                    </div>
                  )}
                  {productionCategoryId === "podcasts-conversations" && (
                    <label className={labelClass}>Speaker format<input className={inputClass} maxLength={120} placeholder="solo / duo / panel" value={getCategoryPanelSettings().speakerFormat} onChange={(e) => patchCategoryPanelSettings({ speakerFormat: e.target.value })} /></label>
                  )}
                  {productionCategoryId === "product-project-demos" && (
                    <label className={labelClass}>Demo step summary<textarea className={inputClass} rows={3} maxLength={2000} value={getCategoryPanelSettings().demoStepSummary} onChange={(e) => patchCategoryPanelSettings({ demoStepSummary: e.target.value })} /></label>
                  )}
                  {productionCategoryId === "documentary-educational" && (
                    <label className={labelClass}>Chapter outline<textarea className={inputClass} rows={3} maxLength={2000} value={getCategoryPanelSettings().chapterOutline} onChange={(e) => patchCategoryPanelSettings({ chapterOutline: e.target.value })} /></label>
                  )}
                  {productionCategoryId === "custom-production" && (
                    <label className={labelClass}>Custom requirements<textarea className={inputClass} rows={3} maxLength={2000} value={getCategoryPanelSettings().customRequirements} onChange={(e) => patchCategoryPanelSettings({ customRequirements: e.target.value })} /></label>
                  )}
                  {productionCategoryId === "cinematic-movie" && (
                    <div className="vs-grid vs-grid-2">
                      <label className={labelClass}>Tone / visual objective<input className={inputClass} maxLength={500} value={getCategoryPanelSettings().campaignObjective} onChange={(e) => patchCategoryPanelSettings({ campaignObjective: e.target.value })} placeholder="Mood, genre, continuity notes" /></label>
                      <label className={labelClass}>Target delivery<input className={inputClass} maxLength={120} value={getCategoryPanelSettings().targetPlatform} onChange={(e) => patchCategoryPanelSettings({ targetPlatform: e.target.value })} placeholder="Festival cut, streaming, trailer" /></label>
                    </div>
                  )}
                  {productionCategoryId === "interviews-presenters" && (
                    <label className={labelClass} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                      <input
                        type="checkbox"
                        checked={getReferencePacks().likenessConsent.granted}
                        onChange={(e) => {
                          const packs = getReferencePacks();
                          setReferencePacks({
                            ...packs,
                            likenessConsent: {
                              granted: e.target.checked,
                              notes: packs.likenessConsent.notes,
                              grantedAt: e.target.checked ? new Date().toISOString() : null,
                            },
                          });
                        }}
                      />
                      Likeness / voice consent granted (required before avatar or lip-sync jobs)
                    </label>
                  )}
                  <div className="vs-toolbar-actions" style={{ marginTop: "0.5rem", flexWrap: "wrap" }}>
                    <button type="button" className="vs-mini" onClick={() => addReferenceEntry("characters")}>Add character</button>
                    <button type="button" className="vs-mini" onClick={() => addReferenceEntry("speakers")}>Add speaker</button>
                    <button type="button" className="vs-mini" onClick={() => addReferenceEntry("presenters")}>Add presenter</button>
                    <button type="button" className="vs-mini" onClick={() => addReferenceEntry("products")}>Add product</button>
                    <button type="button" className="vs-mini" onClick={() => addReferenceEntry("brands")}>Add brand</button>
                  </div>
                  {(["characters", "speakers", "presenters", "products", "brands"] as const).map((kind) => {
                    const list = getReferencePacks()[kind];
                    if (!list.length) return null;
                    return (
                      <div key={kind} style={{ marginTop: "0.5rem" }}>
                        <strong className="vs-help">{kind}</strong>
                        {list.map((entry, index) => (
                          <div key={entry.id} className="vs-grid vs-grid-2" style={{ marginTop: "0.25rem" }}>
                            <input
                              className={inputClass}
                              value={entry.name}
                              maxLength={120}
                              onChange={(e) => {
                                const packs = getReferencePacks();
                                const next = [...packs[kind]];
                                next[index] = { ...entry, name: e.target.value };
                                setReferencePacks({ ...packs, [kind]: next });
                              }}
                            />
                            <input
                              className={inputClass}
                              value={entry.notes}
                              maxLength={1000}
                              placeholder="Notes"
                              onChange={(e) => {
                                const packs = getReferencePacks();
                                const next = [...packs[kind]];
                                next[index] = { ...entry, notes: e.target.value };
                                setReferencePacks({ ...packs, [kind]: next });
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </section>
                <label className={labelClass} style={{ marginTop: "0.85rem" }}>Describe the video (natural language)<textarea maxLength={8000} rows={4} value={productionIdea} onChange={(event) => setProductionIdea(event.target.value)} className={inputClass} placeholder="Example: 30s vertical product launch ad with CTA for Instagram Reels…" /></label>
                <div className="vs-toolbar-actions" style={{ marginTop: "0.75rem" }}>
                  <button type="button" className="vs-btn vs-btn-accent" disabled={planningProduction} onClick={() => void runProductionPlanner()}>{planningProduction ? "Planning…" : "Build production plan"}</button>
                  <button type="button" className="vs-btn" disabled={!productionPlan} onClick={applyProductionPlanToEditor}>Apply plan to editor</button>
                </div>
                {productionPlan && (
                  <div className="vs-alert vs-alert-ok" role="status" style={{ marginTop: "0.75rem" }}>
                    <strong>{productionPlan.productionTypeName}</strong> · {productionPlan.sceneCount} scenes · {productionPlan.durationSeconds}s · {productionPlan.aspectRatio}
                    <div className="vs-help" style={{ marginTop: "0.35rem" }}>{productionPlan.warnings[0] || "Plan is editable. Approve before any paid generation."}</div>
                    <ul className="vs-help" style={{ marginTop: "0.35rem", paddingLeft: "1.1rem" }}>
                      {productionPlan.appropriateEngines.map((engine) => (
                        <li key={engine.id}><strong>{engine.role}:</strong> {engine.available ? "available" : "not ready"}{engine.limitation ? ` — ${engine.limitation}` : ""}</li>
                      ))}
                    </ul>
                    {productionPlan.workflowSteps?.length ? (
                      <ol className="vs-help" style={{ marginTop: "0.5rem", paddingLeft: "1.2rem" }}>
                        {productionPlan.workflowSteps.map((step) => <li key={step}>{step}</li>)}
                      </ol>
                    ) : null}
                    <div className="vs-help" style={{ marginTop: "0.35rem" }}>
                      Storyboard preview: {productionPlan.storyboard.map((scene) => scene.title).join(" → ")}
                    </div>
                    {productionCostEstimate ? (
                      <div className="vs-cost-preview" role="note" aria-label="Indicative Pruna generation cost estimate">
                        <strong>Estimated Pruna storyboard cost · INR</strong>
                        <span>{productionCostEstimate.shotCount} storyboard frames: ₹{productionCostEstimate.storyboardImagesInr.toFixed(2)}</span>
                        <span>Pruna 480p cost-mode video: ₹{(productionCostEstimate.draftTotalInr - productionCostEstimate.storyboardImagesInr).toFixed(2)}</span>
                        <b>Approx. total: ₹{productionCostEstimate.draftTotalInr.toFixed(2)} at 480p · ₹{productionCostEstimate.standardTotalInr.toFixed(2)} at 4K upscale · ₹{productionCostEstimate.native4kTotalInr.toFixed(2)} at native 4K*</b>
                        <small>Planning estimate at ₹{productionCostEstimate.exchangeRate}/USD, including Pruna P-Image storyboard frames. Pruna can make final videos too; its 4K output is upscaled from 768p. Native 4K estimate uses fal Kling V3, which supports 3–15s image-to-video clips. A 5-minute project is assembled from shots. Retries and taxes may add cost. *Native 4K estimate uses a different provider.</small>
                      </div>
                    ) : null}
                    {productionPlan.qualityRecommendation ? (
                      <div className="vs-help" style={{ marginTop: "0.5rem" }}>
                        <strong>Quality layers:</strong> {productionPlan.qualityRecommendation.recommendedLabel}
                        <ul style={{ paddingLeft: "1.1rem", marginTop: "0.25rem" }}>
                          {productionPlan.qualityRecommendation.disclosure.map((line) => <li key={line}>{line}</li>)}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                )}
              </section>
        {(editor.creationMode === "image-to-video" || i2vImageIds.length > 0) && (
          <section className="vs-panel">
            <h2 className="">Image-to-Video</h2>
            <p className="vs-help">Prepare still scenes from library images with prompt, negative prompt, motion, and camera settings. Conventional export is available now. AI motion stays separate and gated — never labeled as Ken Burns.</p>
            <div className="vs-grid vs-grid-2">
              <label className={`${labelClass} `}>Prompt<textarea rows={3} value={i2vPrompt} onChange={(event) => setI2vPrompt(event.target.value)} className={inputClass} /></label>
              <label className={`${labelClass} `}>Negative prompt<textarea rows={2} value={i2vNegative} onChange={(event) => setI2vNegative(event.target.value)} className={inputClass} /></label>
              <label className={`${labelClass} `}>Motion description<textarea rows={2} value={i2vMotion} onChange={(event) => setI2vMotion(event.target.value)} className={inputClass} /></label>
              <label className={labelClass}>Camera movement<select value={i2vCamera} onChange={(event) => setI2vCamera(event.target.value)} className={inputClass}>{listImageToVideoCameraOptions().map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
              <label className={labelClass}>Seconds per image<input type="number" min={2} max={30} value={i2vSeconds} onChange={(event) => setI2vSeconds(Number(event.target.value))} className={inputClass} /></label>
              <label className={labelClass}>Subject preservation<select value={i2vSubject} onChange={(event) => setI2vSubject(event.target.value as typeof i2vSubject)} className={inputClass}><option value="off">Off</option><option value="balanced">Balanced</option><option value="strict">Strict</option></select></label>
              <label className={labelClass}>Visual consistency<select value={i2vConsistency} onChange={(event) => setI2vConsistency(event.target.value as typeof i2vConsistency)} className={inputClass}><option value="off">Off</option><option value="balanced">Balanced</option><option value="strict">Strict</option></select></label>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">{assets.filter((asset) => asset.mimeType.startsWith("image/")).map((asset) => <label key={asset.id} className="flex items-center gap-2 rounded-lg border border-indigo-100 bg-white p-2 text-xs"><input type="checkbox" checked={i2vImageIds.includes(asset.id)} onChange={() => toggleI2vImage(asset.id)} /><span className="truncate">{asset.originalName}</span></label>)}</div>
            <button type="button" disabled={preparingI2v || !i2vImageIds.length || !i2vPrompt.trim()} onClick={() => void prepareImageToVideo()} className="mt-4 vs-btn vs-btn-primary">{preparingI2v ? "Preparing…" : "Prepare Image-to-Video still scenes"}</button>
          </section>
        )}

        {(editor.creationMode === "video-enhancement" || enhanceSourceId) && (
          <section className="vs-panel">
            <h2 className="">Video enhancement</h2>
            <p className="vs-help">Run conventional FFmpeg scale / denoise / optional frame interpolation now. Neural AI upscale/denoise/RIFE remains gated and is never claimed from these filters.</p>
            <div className="vs-grid vs-grid-2">
              <label className={`${labelClass} `}>Source video<select value={enhanceSourceId} onChange={(event) => setEnhanceSourceId(event.target.value)} className={inputClass}><option value="">Choose video</option>{longVideoAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></label>
              <label className={labelClass}>Target long edge<input type="number" min={640} max={3840} step={160} value={enhanceLongEdge} onChange={(event) => setEnhanceLongEdge(Number(event.target.value))} className={inputClass} /></label>
              <label className={labelClass}>Interpolate to FPS <span className="font-normal text-slate-500">(optional)</span><input type="number" min={24} max={60} value={enhanceFps} onChange={(event) => setEnhanceFps(event.target.value === "" ? "" : Number(event.target.value))} className={inputClass} /></label>
              <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={enhanceDenoise} onChange={(event) => setEnhanceDenoise(event.target.checked)} />Denoise (hqdn3d)</label>
            </div>
            <button type="button" disabled={!enhanceSourceId || enhancing} onClick={() => void runConventionalEnhancement()} className="mt-4 vs-btn vs-btn-primary">{enhancing ? "Enhancing…" : "Run conventional enhancement"}</button>
          </section>
        )}

        {(editor.creationMode === "video-to-video" || editor.creationMode === "video-enhancement" || v2vSourceId) && (
          <section className="vs-panel">
            <h2 className="">Video-to-Video / Enhancement (conventional)</h2>
            <p className="vs-help">Reframe, caption, and re-encode a workspace clip. AI restyle is a separate gated generation request.</p>
            <div className="vs-grid vs-grid-2">
              <label className={`${labelClass} `}>Source clip<select value={v2vSourceId} onChange={(event) => setV2vSourceId(event.target.value)} className={inputClass}><option value="">Choose video</option>{longVideoAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></label>
              <label className={`${labelClass} `}>Restyle / enhancement notes<textarea rows={2} value={v2vPrompt} onChange={(event) => setV2vPrompt(event.target.value)} className={inputClass} /></label>
              <label className={labelClass}>Clip start (s)<input type="number" min={0} step={0.1} value={v2vStart} onChange={(event) => setV2vStart(Number(event.target.value))} className={inputClass} /></label>
              <label className={labelClass}>Clip end (s, optional)<input type="number" min={0.1} step={0.1} value={v2vEnd} onChange={(event) => setV2vEnd(event.target.value === "" ? "" : Number(event.target.value))} className={inputClass} /></label>
              <label className={labelClass}>Scene duration (s)<input type="number" min={2} max={1800} value={v2vDuration} onChange={(event) => setV2vDuration(Number(event.target.value))} className={inputClass} /></label>
              <label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={v2vIncludeAudio} onChange={(event) => setV2vIncludeAudio(event.target.checked)} />Include source audio</label>
            </div>
            <button type="button" disabled={!v2vSourceId} onClick={prepareVideoToVideo} className="mt-4 vs-btn vs-btn-primary">Prepare Video-to-Video scenes</button>
          </section>
        )}

        {(editor.creationMode === "clip-to-video" || clipAssetIds.length > 0) && (
          <section className="vs-panel">
            <h2 className="">Clip-to-Video</h2>
            <p className="vs-help">Arrange uploaded clips and images into a timed storyboard, then export.</p>
            <label className="mt-4 block text-sm font-semibold">Seconds per clip<input type="number" min={2} max={60} value={clipSeconds} onChange={(event) => setClipSeconds(Number(event.target.value))} className={inputClass} /></label>
            <label className="mt-3 block text-sm font-semibold">Narration seed<textarea rows={2} value={clipNarration} onChange={(event) => setClipNarration(event.target.value)} className={inputClass} /></label>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">{assets.filter((asset) => asset.mimeType.startsWith("image/") || asset.mimeType.startsWith("video/")).map((asset) => <label key={asset.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"><input type="checkbox" checked={clipAssetIds.includes(asset.id)} onChange={() => toggleClipAsset(asset.id)} /><span className="truncate">{asset.originalName}</span></label>)}</div>
            <button type="button" disabled={!clipAssetIds.length} onClick={prepareClipToVideo} className="mt-4 vs-btn vs-btn-primary">Build Clip-to-Video scenes</button>
          </section>
        )}

        {(editor.creationMode === "presentation-to-video" || pptxAssets.length > 0) && <section className="vs-panel"><h2 className="">Presentation import</h2><p className="vs-help">Imports embedded PNG/JPEG/WebP slide images from a PPTX into timed still scenes. Not AI narration.</p><div className="vs-grid vs-grid-2"><label className={labelClass}>PPTX asset<select value={presentationAssetId} onChange={(event) => setPresentationAssetId(event.target.value)} className={inputClass}><option value="">Choose presentation</option>{pptxAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></label><label className={labelClass}>Seconds per slide<input type="number" min={2} max={60} value={secondsPerSlide} onChange={(event) => setSecondsPerSlide(Number(event.target.value))} className={inputClass} /></label></div><button type="button" disabled={importingPresentation || !presentationAssetId} onClick={() => void importPresentation()} className="mt-4 vs-btn vs-btn-primary">{importingPresentation ? "Importing…" : "Import slides as scenes"}</button>{importSkipSummary && <p className="mt-3 text-xs text-amber-900" role="status">{importSkipSummary}</p>}</section>}

        {(editor.creationMode === "image-sequence-to-video" || sequenceImageIds.length > 0) && <section className="vs-panel"><h2 className="">Image Sequence-to-Video</h2><p className="vs-help">Order workspace stills into timed scenes. FFmpeg assembly only — no AI motion between frames.</p><label className="mt-4 block text-sm font-semibold">Seconds per image<input type="number" min={2} max={30} value={sequenceSeconds} onChange={(event) => setSequenceSeconds(Number(event.target.value))} className={inputClass} /></label><div className="mt-4 grid gap-2 sm:grid-cols-2">{assets.filter((asset) => asset.mimeType.startsWith("image/")).map((asset) => <label key={asset.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"><input type="checkbox" checked={sequenceImageIds.includes(asset.id)} onChange={() => toggleSequenceImage(asset.id)} /><span className="truncate">{asset.originalName}</span></label>)}</div><button type="button" onClick={buildImageSequence} className="mt-4 vs-btn">Build image-sequence scenes</button></section>}

        {(editor.creationMode === "product-image-marketing-video" || productImageIds.length > 0 || assets.some((asset) => asset.mimeType.startsWith("image/"))) && <section className="vs-panel"><h2 className="">Product-image marketing storyboard</h2><p className="vs-help">Builds timed still scenes from workspace product photos with titles, captions, and branding hooks. Not AI product animation.</p><div className="vs-grid vs-grid-2"><label className={labelClass}>Product name<input value={productName} onChange={(event) => setProductName(event.target.value)} className={inputClass} /></label><label className={labelClass}>Seconds per image<input type="number" min={2} max={30} value={productSeconds} onChange={(event) => setProductSeconds(Number(event.target.value))} className={inputClass} /></label><label className={`${labelClass} `}>Value proposition<textarea rows={3} value={productValue} onChange={(event) => setProductValue(event.target.value)} className={inputClass} /></label><label className={`${labelClass} `}>Call to action<input value={productCta} onChange={(event) => setProductCta(event.target.value)} className={inputClass} /></label></div><div className="mt-4 grid gap-2 sm:grid-cols-2">{assets.filter((asset) => asset.mimeType.startsWith("image/")).map((asset) => <label key={asset.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-xs"><input type="checkbox" checked={productImageIds.includes(asset.id)} onChange={() => toggleProductImage(asset.id)} /><span className="truncate">{asset.originalName}</span></label>)}</div><button type="button" onClick={buildProductMarketing} className="mt-4 vs-btn">Build product still scenes</button></section>}

        <section className="vs-panel"><h2 className="">Delivery presets</h2><p className="vs-help">Applies aspect ratio, resolution, and suggested duration for conventional exports. Does not publish to platforms.</p><div className="mt-4 flex flex-wrap gap-3"><select value={selectedDeliveryPreset} onChange={(event) => setSelectedDeliveryPreset(event.target.value)} className={inputClass}><option value="">Choose preset</option>{deliveryPresets.map((preset) => <option key={preset.id} value={preset.id}>{preset.label}</option>)}</select><button type="button" onClick={applyDeliveryPreset} className="vs-btn">Apply preset</button></div></section>

        {(editor.creationMode === "long-video-repurposing" || longVideoAssets.length > 0 || editor.reelCollection.reels.length > 0) && <section className="vs-panel" aria-labelledby="vs-reel-heading"><h2 id="vs-reel-heading">Long video → shorts (manual / transcript-assisted)</h2><p className="vs-help"><strong>Not automatic AI highlight detection.</strong> Path A: type highlight ranges (<code>start,end,title</code>). Path B: paste timed transcript cues and run <em>transcript-based assistance</em> (keyword/structure heuristics only — not speech recognition, not embeddings).</p><div className="vs-alert vs-alert-ok" role="note" style={{ margin: "0.75rem 0 0" }}>ASR-backed automatic discovery stays blocked until <code>ASR_PROVIDER_APPROVED</code>. Do not describe heuristic results as AI discovery.</div><div className="mt-4 grid gap-3"><label className={labelClass}>Long source video<select value={highlightSourceId} onChange={(event) => setHighlightSourceId(event.target.value)} className={inputClass} aria-required="true"><option value="">Choose video</option>{longVideoAssets.map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></label><label className={labelClass}>Manual highlight ranges<textarea rows={4} value={highlightDraft} onChange={(event) => setHighlightDraft(event.target.value)} className={inputClass} aria-describedby="vs-reel-help" /></label><label className={labelClass}>Pasted transcript cues (transcript assistance, not ASR)<textarea rows={3} value={transcriptDraft} onChange={(event) => setTranscriptDraft(event.target.value)} className={inputClass} aria-describedby="vs-reel-help" /></label><p id="vs-reel-help" className="vs-help">Cue format: <code>startSeconds,endSeconds,text</code>. Scoring ranks pasted text only.</p></div><div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={applyHighlights} className="vs-btn">Build from manual ranges</button><button type="button" onClick={applyTranscriptHighlights} className="vs-btn">Assist from pasted transcript (not ASR)</button><button type="button" disabled={!editor.id || requestingReelPack || !editor.reelCollection.reels.length} onClick={() => void requestReelPack()} className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50">{requestingReelPack ? "Queueing…" : "Queue reel-pack exports"}</button><button type="button" disabled={!editor.id} onClick={() => void cancelReelPack()} className="rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-800 disabled:opacity-50">Cancel active reel jobs</button></div>{editor.reelCollection.reels.length > 0 && <div className="mt-4 space-y-3">{editor.reelCollection.reels.map((reel, index) => <div key={reel.id} className="rounded-xl border border-slate-200 p-3 grid gap-2 sm:grid-cols-2"><p className=" text-sm font-semibold">Reel {index + 1} · {reel.title}</p><label className={labelClass}>Title<input value={reel.title} onChange={(event) => update("reelCollection", updateReel(editor.reelCollection, reel.id, { title: event.target.value }))} className={inputClass} /></label><label className={labelClass}>Aspect ratio<select value={reel.aspectRatio} onChange={(event) => update("reelCollection", updateReel(editor.reelCollection, reel.id, { aspectRatio: event.target.value }))} className={inputClass}>{["9:16", "16:9", "1:1", "4:5", "3:2"].map((ratio) => <option key={ratio}>{ratio}</option>)}</select></label><label className={labelClass}>Start (s)<input type="number" min={0} step={0.1} value={reel.startSeconds} onChange={(event) => update("reelCollection", updateReel(editor.reelCollection, reel.id, { startSeconds: Number(event.target.value) }))} className={inputClass} /></label><label className={labelClass}>End (s)<input type="number" min={0.1} step={0.1} value={reel.endSeconds} onChange={(event) => update("reelCollection", updateReel(editor.reelCollection, reel.id, { endSeconds: Number(event.target.value) }))} className={inputClass} /></label><label className={labelClass}>Export target<select value={reel.exportResolution} onChange={(event) => update("reelCollection", updateReel(editor.reelCollection, reel.id, { exportResolution: event.target.value }))} className={inputClass}><option value="HD">HD</option><option value="FULL_HD">Full HD</option><option value="4K" disabled>4K (gated)</option></select></label><label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={reel.brandingEnabled} onChange={(event) => update("reelCollection", updateReel(editor.reelCollection, reel.id, { brandingEnabled: event.target.checked }))} />Include project branding</label><label className={`${labelClass} `}>Narration / captions seed<textarea rows={2} value={reel.narration} onChange={(event) => update("reelCollection", updateReel(editor.reelCollection, reel.id, { narration: event.target.value }))} className={inputClass} /></label><div className=" flex flex-wrap gap-2"><button type="button" disabled={index === 0} onClick={() => update("reelCollection", reorderReelCollection(editor.reelCollection, index, index - 1))} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-40">Move up</button><button type="button" disabled={index === editor.reelCollection.reels.length - 1} onClick={() => update("reelCollection", reorderReelCollection(editor.reelCollection, index, index + 1))} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-40">Move down</button><button type="button" onClick={() => update("reelCollection", deleteReel(editor.reelCollection, reel.id))} className="rounded-md border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700">Delete reel</button></div></div>)}</div>}{reelPackProgress && <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs"><p className="font-semibold">Reel-pack progress: {reelPackProgress.overallProgress}% · {reelPackProgress.totals.succeeded} succeeded · {reelPackProgress.totals.failed} failed/cancelled · {reelPackProgress.totals.active} active</p><ul className="mt-2 space-y-2">{reelPackProgress.items.map((item) => <li key={item.reelId} className="rounded-lg border border-slate-200 bg-white p-2"><strong>{item.title}</strong> · {item.status.replaceAll("_", " ")} · {item.progress}%{item.outputAssetId && <a href={`${base}/assets/${encodeURIComponent(item.outputAssetId)}/content`} download className="ml-2 font-semibold underline">Download</a>}{item.errorMessage && <p className="mt-1 text-rose-700">{item.errorMessage}</p>}</li>)}</ul></div>}</section>}

        {(editor.creationMode === "text-to-video" || editor.scenes.some((scene) => !scene.assetReference)) && (
          <section className="vs-panel">
            <h2 className="">Text-to-Video preparation</h2>
            <p className="vs-help">Builds timed storyboard scenes and professional text-card PNGs from your title, brief, and script. This is conventional assembly — not AI motion. After preparation, edit scenes, save, and request a real MP4 render.</p>
            <button
              type="button"
              disabled={preparingTextToVideo || !editor.title.trim() || !editor.brief.trim()}
              onClick={() => void prepareTextToVideo()}
              className="mt-4 vs-btn vs-btn-primary"
            >
              {preparingTextToVideo ? "Preparing text-card scenes…" : "Prepare Text-to-Video storyboard"}
            </button>
          </section>
        )}


            </>)}

            {studioNav === "brief" && (
        <section className="vs-panel"><h2>Research and fact check</h2><p className="vs-help">Manual research only unless a research provider is configured. The app never invents sources or verification results.</p><label className="vs-label" style={{ marginTop: "0.75rem" }}>Freeform research notes<textarea maxLength={5000} rows={4} value={editor.researchNotes} onChange={(event) => update("researchNotes", event.target.value)} className={inputClass} /></label><div style={{ marginTop: "0.75rem", display: "flex", justifyContent: "space-between", gap: "0.5rem" }}><h3 style={{ margin: 0, fontSize: "0.8rem" }}>Structured claims</h3><button type="button" onClick={() => update("researchClaims", [...editor.researchClaims, { claim: "", sourceUrl: "", status: "unchecked", checkedBy: "", checkedAt: "", sceneIndexes: [], origin: "manual" }])} className="vs-btn">Add claim</button></div><div className="vs-grid" style={{ marginTop: "0.65rem" }}>{editor.researchClaims.map((claim, index) => <div key={index} className="vs-scene-card vs-grid vs-grid-2"><label className={labelClass} style={{ gridColumn: "1 / -1" }}>Claim<input value={claim.claim} onChange={(event) => updateClaim(index, { claim: event.target.value })} className={inputClass} /></label><label className={labelClass}>Source URL<input value={claim.sourceUrl} onChange={(event) => updateClaim(index, { sourceUrl: event.target.value })} className={inputClass} /></label><label className={labelClass}>Status<select value={claim.status} onChange={(event) => updateClaim(index, { status: event.target.value as ResearchClaim["status"] })} className={inputClass}><option value="unchecked">Unchecked</option><option value="supported">Supported</option><option value="needs-review">Needs review</option></select></label><label className={labelClass}>Origin<select value={claim.origin ?? "manual"} onChange={(event) => updateClaim(index, { origin: event.target.value as ResearchClaim["origin"] })} className={inputClass}><option value="manual">Manual entry</option><option value="provider" disabled>Provider (unavailable)</option></select></label><label className={labelClass}>Checked by<input value={claim.checkedBy} onChange={(event) => updateClaim(index, { checkedBy: event.target.value })} className={inputClass} /></label><label className={labelClass}>Checked at<input value={claim.checkedAt} onChange={(event) => updateClaim(index, { checkedAt: event.target.value })} className={inputClass} /></label><label className={labelClass} style={{ gridColumn: "1 / -1" }}>Linked scenes<select multiple value={(claim.sceneIndexes ?? []).map(String)} onChange={(event) => updateClaim(index, { sceneIndexes: Array.from(event.target.selectedOptions).map((option) => Number(option.value)) })} className={inputClass} style={{ minHeight: "5rem" }}>{editor.scenes.map((scene, sceneIndex) => <option key={sceneIndex} value={sceneIndex}>{sceneIndex + 1} · {scene.title || "Untitled"}</option>)}</select></label><button type="button" onClick={() => update("researchClaims", editor.researchClaims.filter((_, position) => position !== index))} className="vs-mini vs-mini-danger">Remove</button></div>)}</div></section>
            )}

            {studioNav === "script" && (
        <section className="vs-panel"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="">3 · Script</h2><p className="vs-help">Write manually or draft via Content Studio text provider. Used by Text-to-Video preparation when present.</p></div><button type="button" disabled={generatingScript} onClick={() => void generateScript()} className="vs-btn vs-btn-primary">{generatingScript ? "Creating script draft…" : "Draft script with Content Studio provider"}</button></div><textarea maxLength={20000} rows={10} value={editor.script} onChange={(event) => update("script", event.target.value)} className={`${inputClass} resize-y leading-7`} /></section>


            )}

            {studioNav === "storyboard" && (
        <section className="vs-panel"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="">4 · Storyboard scenes</h2><p className="vs-help">Clip start/end, short-clip policy, split/merge, multi-track preview, and undo/redo are conventional editing controls.</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={!undoStack.length} onClick={undoEdit} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Undo</button><button type="button" disabled={!redoStack.length} onClick={redoEdit} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Redo</button><button type="button" onClick={fitStoryboardDurations} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Fit durations to target</button><button type="button" onClick={applyScriptNarrations} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Apply script → narration</button><button type="button" onClick={applyKitToScenes} disabled={!getProductionKit().selected.length} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Apply kit → scenes</button><button type="button" onClick={seedSceneCaptions} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold">Seed captions</button><button type="button" disabled={editor.scenes.length >= 50} onClick={() => commitScenes([...editor.scenes, blankScene(`Scene ${editor.scenes.length + 1}`)])} className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">Add scene</button></div></div><div className="mt-4 rounded-xl bg-slate-50 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-700">Planned timeline: {sceneTimeline.plannedSeconds}s of {sceneTimeline.targetDurationSeconds}s</span><span role="status" aria-live="polite" className={`text-xs ${sceneTimeline.overrunSeconds ? "font-semibold text-rose-700" : "text-slate-600"}`}>{sceneTimeline.overrunSeconds ? `${sceneTimeline.overrunSeconds}s over the target` : `${sceneTimeline.remainingSeconds}s unassigned`}</span></div><div className="mt-3 space-y-2">{multiTrack.tracks.map((track) => <div key={track}><div className="flex items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">{track}{multiTrack.mutedTracks.includes(track) ? " · muted" : ""}</p><button type="button" className="vs-mini" onClick={() => toggleTrackMute(track)}>{multiTrack.mutedTracks.includes(track) ? "Unmute" : "Mute"}</button></div><div className="mt-1 flex h-6 overflow-hidden rounded bg-white ring-1 ring-slate-200">{multiTrack.clips.filter((clip) => clip.track === track).map((clip) => <div key={clip.id} title={clip.label} className="h-full border-r border-slate-100 text-[9px] leading-6" style={{ width: `${Math.max(4, (clip.endSeconds - clip.startSeconds) / Math.max(1, multiTrack.totalSeconds) * 100)}%`, background: clip.muted ? "#e2e8f0" : "#c7d2fe", color: clip.muted ? "#64748b" : "#312e81", opacity: clip.muted ? 0.55 : 1 }}>{clip.label.slice(0, 12)}</div>)}</div></div>)}</div><div className="mt-3 vs-grid vs-grid-2"><label className={labelClass}>Music volume<input type="number" min={0} max={1} step={0.05} value={editor.presenterSettings.timelineSettings?.trackVolumes.music ?? editor.musicSettings.volume} onChange={(e) => patchTimelineSettings({ trackVolumes: { ...(editor.presenterSettings.timelineSettings?.trackVolumes || emptyTimelineSettings().trackVolumes), music: Number(e.target.value) } })} className={inputClass} /></label><label className={labelClass}>Overlay window (s)<span className="flex gap-1"><input type="number" min={0} step={0.1} className={inputClass} value={editor.presenterSettings.timelineSettings?.overlay.startSeconds ?? 0} onChange={(e) => patchTimelineSettings({ overlay: { ...(editor.presenterSettings.timelineSettings?.overlay || emptyTimelineSettings().overlay), startSeconds: Number(e.target.value) } })} /><input type="number" min={0.1} step={0.1} className={inputClass} value={editor.presenterSettings.timelineSettings?.overlay.endSeconds ?? 3} onChange={(e) => patchTimelineSettings({ overlay: { ...(editor.presenterSettings.timelineSettings?.overlay || emptyTimelineSettings().overlay), endSeconds: Number(e.target.value) } })} /></span></label><label className={labelClass}>Logo overlay position<select className={inputClass} value={editor.presenterSettings.timelineSettings?.overlay.position || "bottom-right"} onChange={(e) => patchTimelineSettings({ overlay: { ...(editor.presenterSettings.timelineSettings?.overlay || emptyTimelineSettings().overlay), position: e.target.value as TimelineSettings["overlay"]["position"] } })}><option value="top-left">Top left</option><option value="top-right">Top right</option><option value="bottom-left">Bottom left</option><option value="bottom-right">Bottom right</option></select></label><label className={labelClass}>Default transition<select className={inputClass} value={editor.presenterSettings.timelineSettings?.defaultTransition || "cut"} onChange={(e) => patchTimelineSettings({ defaultTransition: e.target.value as TimelineSettings["defaultTransition"] })}><option value="cut">Cut</option><option value="fade">Fade</option><option value="dissolve">Dissolve</option><option value="wipe-left">Wipe left</option><option value="wipe-right">Wipe right</option></select></label><label className={labelClass}>Music volume keyframe at playhead<button type="button" className="vs-mini" onClick={() => {
                  const settings = editor.presenterSettings.timelineSettings || emptyTimelineSettings();
                  const value = settings.trackVolumes.music;
                  const next = upsertKeyframe(settings.keyframes, {
                    id: `kf-music-vol-${playheadSeconds}`,
                    timeSeconds: playheadSeconds,
                    property: "volume",
                    value,
                    easing: "linear",
                    targetId: "music-0",
                  });
                  patchTimelineSettings({ keyframes: next });
                  setNotice(`Music volume keyframe at ${playheadSeconds.toFixed(2)}s = ${value}`);
                }}>Add keyframe @ {playheadSeconds.toFixed(1)}s</button></label><label className={labelClass}>Logo overlay keyframes at playhead<span className="flex flex-wrap gap-1"><button type="button" className="vs-mini" onClick={() => {
                  const settings = editor.presenterSettings.timelineSettings || emptyTimelineSettings();
                  const next = upsertKeyframe(settings.keyframes, {
                    id: `kf-logo-opacity-${playheadSeconds}`,
                    timeSeconds: playheadSeconds,
                    property: "opacity",
                    value: 1,
                    easing: "linear",
                    targetId: "overlay-logo",
                  });
                  patchTimelineSettings({ keyframes: next });
                  setNotice(`Logo opacity keyframe at ${playheadSeconds.toFixed(2)}s = 1`);
                }}>Opacity 1</button><button type="button" className="vs-mini" onClick={() => {
                  const settings = editor.presenterSettings.timelineSettings || emptyTimelineSettings();
                  const next = upsertKeyframe(settings.keyframes, {
                    id: `kf-logo-opacity-low-${playheadSeconds}`,
                    timeSeconds: playheadSeconds,
                    property: "opacity",
                    value: 0.35,
                    easing: "linear",
                    targetId: "overlay-logo",
                  });
                  patchTimelineSettings({ keyframes: next });
                  setNotice(`Logo opacity keyframe at ${playheadSeconds.toFixed(2)}s = 0.35`);
                }}>Opacity 0.35</button><button type="button" className="vs-mini" onClick={() => {
                  const settings = editor.presenterSettings.timelineSettings || emptyTimelineSettings();
                  let next = upsertKeyframe(settings.keyframes, {
                    id: `kf-logo-x-${playheadSeconds}`,
                    timeSeconds: playheadSeconds,
                    property: "positionX",
                    value: 0.08,
                    easing: "linear",
                    targetId: "overlay-logo",
                  });
                  next = upsertKeyframe(next, {
                    id: `kf-logo-y-${playheadSeconds}`,
                    timeSeconds: playheadSeconds,
                    property: "positionY",
                    value: 0.08,
                    easing: "linear",
                    targetId: "overlay-logo",
                  });
                  patchTimelineSettings({ keyframes: next });
                  setNotice(`Logo position keyframe at ${playheadSeconds.toFixed(2)}s → top-left`);
                }}>Pos top-left</button></span></label></div></div><div className="mt-4 space-y-4">{editor.scenes.map((scene, index) => {
          const isVideo = assets.some((asset) => asset.id === scene.assetReference && asset.mimeType.startsWith("video/"));
          return <fieldset key={`${index}-${scene.title}`} className="rounded-xl border border-slate-200 p-4"><legend className="px-2 text-sm font-bold">Scene {index + 1} · {scene.durationSeconds}s</legend><div className="mb-3 flex flex-wrap justify-end gap-2"><button type="button" disabled={index === 0} onClick={() => moveScene(index, -1)} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-40">Move up</button><button type="button" disabled={index === editor.scenes.length - 1} onClick={() => moveScene(index, 1)} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-40">Move down</button><button type="button" disabled={editor.scenes.length >= 50} onClick={() => duplicateScene(index)} className="rounded-md border border-indigo-200 px-2 py-1 text-xs font-semibold text-indigo-800 disabled:opacity-40">Duplicate</button><label className="flex items-center gap-1 text-xs font-semibold">Split at<input type="number" min={1} max={Math.max(1, scene.durationSeconds - 1)} value={splitAtByScene[index] ?? Math.floor(scene.durationSeconds / 2)} onChange={(event) => setSplitAtByScene((current) => ({ ...current, [index]: Number(event.target.value) }))} className="w-16 rounded border border-slate-300 px-1 py-0.5" /><button type="button" disabled={scene.durationSeconds < 2 || editor.scenes.length >= 50} onClick={() => splitScene(index)} className="rounded-md border border-slate-300 px-2 py-1 disabled:opacity-40">Split</button></label><button type="button" disabled={index >= editor.scenes.length - 1} onClick={() => mergeScene(index)} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-40">Merge next</button><button type="button" disabled={editor.scenes.length <= 1} onClick={() => deleteScene(index)} className="rounded-md border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 disabled:opacity-40">Delete scene</button><button type="button" disabled={!editor.id || requestingGeneration} onClick={() => requestSceneRegeneration(index)} className="rounded-md border border-amber-200 px-2 py-1 text-xs font-semibold text-amber-900 disabled:opacity-40">Request AI regen</button></div><p className="vs-help" style={{ marginBottom: "0.5rem" }}>Status: {scene.generationStatus || "not_requested"} · Engine: {scene.compatibleEngine || "unassigned"}</p><div className="grid gap-3 sm:grid-cols-2"><label className={labelClass}>Provider for this shot<select value={scene.providerId || ""} onChange={(event) => updateScene(index, { providerId: event.target.value })} className={inputClass}><option value="">Workspace default</option>{providerOptions.map((option) => <option key={option.id} value={option.id}>{option.label}{option.configured ? "" : " · setup required"}</option>)}</select><span className="vs-help">{scene.providerId ? (providerOptions.find((option) => option.id === scene.providerId)?.pricing || providerOptions.find((option) => option.id === scene.providerId)?.message) : "Uses the workspace default provider."}</span></label><label className={labelClass}>Scene title<input required maxLength={120} value={scene.title} onChange={(event) => updateScene(index, { title: event.target.value })} className={inputClass} /></label><label className={labelClass}>Duration (seconds)<input type="number" min={1} max={1800} value={scene.durationSeconds} onChange={(event) => updateScene(index, { durationSeconds: Number(event.target.value) })} className={inputClass} /></label><label className={`${labelClass} `}>Visual direction<textarea maxLength={1500} rows={2} value={scene.visualDirection} onChange={(event) => updateScene(index, { visualDirection: event.target.value })} className={inputClass} /></label><label className={`${labelClass} `}>Scene narration<textarea maxLength={3000} rows={2} value={scene.narration} onChange={(event) => updateScene(index, { narration: event.target.value })} className={inputClass} /></label><label className={labelClass}>Presenter<select value={scene.presenterMode} onChange={(event) => updateScene(index, { presenterMode: event.target.value })} className={inputClass}><option value="none">No presenter</option><option value="on-camera">On camera</option><option value="voiceover">Voiceover only</option></select></label><label className={labelClass}>Transition<select value={scene.transition} onChange={(event) => {
            try {
              commitScenes(setSceneTransition(editor.scenes, index, event.target.value));
              setError("");
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Transition could not be set.");
            }
          }} className={inputClass}><option value="cut">Cut</option><option value="fade">Fade through black</option><option value="dissolve">Dissolve</option><option value="wipe-left">Wipe left</option><option value="wipe-right">Wipe right</option></select></label><label className={`${labelClass} `}>Uploaded scene media<select value={scene.assetReference} onChange={(event) => { const assetReference = event.target.value; const videoSource = assets.some((asset) => asset.id === assetReference && asset.mimeType.startsWith("video/")); updateScene(index, { assetReference, ...(videoSource ? {} : { sourceAudioEnabled: false, sourceStartSeconds: 0, sourceEndSeconds: null }) }); }} className={inputClass}><option value="">No uploaded media</option>{assets.filter((asset) => (asset.mimeType.startsWith("image/") || asset.mimeType.startsWith("video/")) && (asset.videoProjectId === null || asset.videoProjectId === editor.id)).map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName} · {asset.mimeType}</option>)}</select></label><label className={labelClass}>Clip start (seconds)<input type="number" min={0} max={1799} step={0.1} value={scene.sourceStartSeconds} disabled={!isVideo} onChange={(event) => updateScene(index, { sourceStartSeconds: Number(event.target.value) })} className={`${inputClass} disabled:opacity-50`} /></label><label className={labelClass}>Clip end (seconds, optional)<input type="number" min={0.1} max={1800} step={0.1} value={scene.sourceEndSeconds ?? ""} disabled={!isVideo} onChange={(event) => updateScene(index, { sourceEndSeconds: event.target.value === "" ? null : Number(event.target.value) })} className={`${inputClass} disabled:opacity-50`} /></label><button type="button" disabled={!isVideo} onClick={() => applySceneTrim(index)} className="rounded-md border border-slate-300 px-2 py-1 text-xs font-semibold disabled:opacity-40">Apply trim to duration</button><label className={labelClass}>If clip is shorter than scene<select value={scene.shortClipPolicy} disabled={!isVideo} onChange={(event) => updateScene(index, { shortClipPolicy: event.target.value as VideoScene["shortClipPolicy"] })} className={`${inputClass} disabled:opacity-50`}><option value="loop">Loop source</option><option value="freeze">Freeze last frame</option><option value="error">Fail render</option></select></label><label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={scene.sourceAudioEnabled} disabled={!isVideo} onChange={(event) => updateScene(index, { sourceAudioEnabled: event.target.checked })} />Include source clip audio</label><label className={labelClass}>Source clip volume<input type="number" min={0} max={1} step={0.05} value={scene.sourceAudioVolume} disabled={!scene.sourceAudioEnabled} onChange={(event) => updateScene(index, { sourceAudioVolume: Number(event.target.value) })} className={`${inputClass} disabled:opacity-50`} /></label><label className={`${labelClass} `}>Recorded voiceover<select value={scene.voiceoverAssetReference} onChange={(event) => { const voiceoverAssetReference = event.target.value; updateScene(index, { voiceoverAssetReference }); if (voiceoverAssetReference) update("voiceoverSettings", { ...editor.voiceoverSettings, enabled: true }); }} className={inputClass}><option value="">No recorded voiceover</option>{assets.filter((asset) => asset.mimeType.startsWith("audio/") && (asset.videoProjectId === null || asset.videoProjectId === editor.id)).map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></label><label className={`${labelClass} `}>Caption cues <span className="font-normal text-slate-500">(one per line: start,end,text — relative to scene start)</span><textarea rows={3} value={scene.captionCues.map((cue) => `${cue.startSeconds},${cue.endSeconds},${cue.text}`).join("\n")} onChange={(event) => {
            const captionCues = event.target.value.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
              const [startRaw, endRaw, ...textParts] = line.split(",");
              return { startSeconds: Number(startRaw), endSeconds: Number(endRaw), text: textParts.join(",").trim() };
            });
            updateScene(index, { captionCues });
          }} className={inputClass} /></label></div></fieldset>;
        })}</div></section>


            )}

            {studioNav === "voice" && (<>
        <section className="vs-panel"><h2 className="">5 · Voice, presenter and delivery</h2><p className="vs-help">Recorded clips mix into renders. Speech synthesis and AI presenters remain unavailable on this machine.</p><div className="vs-grid vs-grid-2"><label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={editor.voiceoverSettings.enabled} onChange={(event) => update("voiceoverSettings", { ...editor.voiceoverSettings, enabled: event.target.checked })} />Include selected recorded voice clips</label><label className={labelClass}>Voice language<input maxLength={80} value={editor.voiceoverSettings.language} onChange={(event) => update("voiceoverSettings", { ...editor.voiceoverSettings, language: event.target.value })} className={inputClass} /></label><label className={labelClass}>Voice selection<select value={editor.voiceoverSettings.gender} onChange={(event) => update("voiceoverSettings", { ...editor.voiceoverSettings, gender: event.target.value })} className={inputClass}><option value="female">Female</option><option value="male">Male</option><option value="none">No voice selection</option></select></label><label className={labelClass}>Speaking style<input maxLength={100} value={editor.voiceoverSettings.style} onChange={(event) => update("voiceoverSettings", { ...editor.voiceoverSettings, style: event.target.value })} className={inputClass} /></label><label className={labelClass}>Voice speed<input type="number" min={0.5} max={2} step={0.05} value={editor.voiceoverSettings.speed} onChange={(event) => update("voiceoverSettings", { ...editor.voiceoverSettings, speed: Number(event.target.value) })} className={inputClass} /></label><label className={labelClass}>Voice pitch<input type="number" min={-12} max={12} value={editor.voiceoverSettings.pitch} onChange={(event) => update("voiceoverSettings", { ...editor.voiceoverSettings, pitch: Number(event.target.value) })} className={inputClass} /></label><label className={`${labelClass} `}>Pronunciation guidance<textarea rows={3} value={pronunciationText} onChange={(event) => setPronunciationText(event.target.value)} className={inputClass} /></label><label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={editor.presenterSettings.enabled} onChange={(event) => update("presenterSettings", { ...editor.presenterSettings, enabled: event.target.checked })} />Presenter requested</label><label className={labelClass}>Presenter notes<input maxLength={1000} value={editor.presenterSettings.description} onChange={(event) => update("presenterSettings", { ...editor.presenterSettings, description: event.target.value })} className={inputClass} /></label><label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={editor.subtitleSettings.enabled} onChange={(event) => update("subtitleSettings", { ...editor.subtitleSettings, enabled: event.target.checked })} />Subtitles requested</label><label className={labelClass}>Subtitle language<input maxLength={80} value={editor.subtitleSettings.language} onChange={(event) => update("subtitleSettings", { ...editor.subtitleSettings, language: event.target.value })} className={inputClass} /></label><label className={labelClass}>Subtitle style<select value={editor.subtitleSettings.style} onChange={(event) => update("subtitleSettings", { ...editor.subtitleSettings, style: event.target.value })} className={inputClass}><option>Clean</option><option>Bold</option><option>Minimal</option></select></label><label className={labelClass}>User-supplied music<select value={editor.musicSettings.choice} onChange={(event) => update("musicSettings", { ...editor.musicSettings, choice: event.target.value })} className={inputClass}><option value="none">No music file</option>{assets.filter((asset) => asset.mimeType.startsWith("audio/")).map((asset) => <option key={asset.id} value={`asset:${asset.id}`}>{asset.originalName}</option>)}</select></label><label className={labelClass}>Recorded voice volume<input type="number" min={0} max={1} step={0.05} value={editor.voiceoverSettings.volume} onChange={(event) => update("voiceoverSettings", { ...editor.voiceoverSettings, volume: Number(event.target.value) })} className={inputClass} /></label><label className={labelClass}>Music volume<input type="number" min={0} max={1} step={0.05} value={editor.musicSettings.volume} onChange={(event) => update("musicSettings", { ...editor.musicSettings, volume: Number(event.target.value) })} className={inputClass} /></label><label className="flex items-center gap-3 text-sm font-semibold"><input type="checkbox" checked={editor.brandingSettings.enabled} onChange={(event) => update("brandingSettings", { ...editor.brandingSettings, enabled: event.target.checked })} />Branding requested</label><label className={labelClass}>Brand name<input maxLength={120} value={editor.brandingSettings.brandName} onChange={(event) => update("brandingSettings", { ...editor.brandingSettings, brandName: event.target.value })} className={inputClass} /></label><label className={labelClass}>Brand color<input type="color" value={editor.brandingSettings.primaryColor} onChange={(event) => update("brandingSettings", { ...editor.brandingSettings, primaryColor: event.target.value })} className={`${inputClass} h-11`} /></label><label className={labelClass}>Workspace logo<select value={editor.brandingSettings.logoReference} onChange={(event) => update("brandingSettings", { ...editor.brandingSettings, logoReference: event.target.value })} className={inputClass}><option value="">No logo selected</option>{assets.filter((asset) => asset.mimeType.startsWith("image/") && (asset.videoProjectId === null || asset.videoProjectId === editor.id)).map((asset) => <option key={asset.id} value={asset.id}>{asset.originalName}</option>)}</select></label></div></section>
        <section className="vs-panel"><h2 className="">Brand kit</h2><p className="vs-help">Applies a workspace brand name, audience, and voice style. Logos remain media-library selections.</p><div className="mt-4 flex flex-wrap gap-3"><select value={selectedBrandId} onChange={(event) => setSelectedBrandId(event.target.value)} className={inputClass}><option value="">Choose workspace brand</option>{brands.map((brand) => <option key={brand.id} value={brand.id}>{brand.name}</option>)}</select><button type="button" onClick={applyBrand} className="vs-btn">Apply brand kit</button></div></section>
            </>)}

            {studioNav === "qc" && (
              <section className="vs-panel" aria-labelledby="vs-layer-c-heading">
                <h2 id="vs-layer-c-heading">Layer C human review</h2>
                <p className="vs-help">Inspect genuine owned Wan samples. Layers A/B are automated. Quality Verified requires your checklist, evidence notes, reviewer identity, and an explicit approve — never auto-granted. Fixture media is permanently ineligible.</p>
                <button type="button" className="vs-btn" style={{ marginTop: "0.5rem" }} disabled={qcLoading} onClick={() => void loadQcSamples()}>{qcLoading ? "Loading…" : "Refresh samples"}</button>
                {qcSamples.length === 0 && !qcLoading ? <p className="vs-help" style={{ marginTop: "0.75rem" }}>No samples listed yet.</p> : null}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Sample
                      <select className={inputClass} value={qcSelectedId} onChange={(event) => selectQcSample(event.target.value)}>
                        {qcSamples.map((sample) => (
                          <option key={sample.sampleId} value={sample.sampleId}>
                            {sample.title}{sample.available ? "" : " (missing)"}{sample.qualityVerified ? " · VERIFIED" : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    {(() => {
                      const sample = qcSamples.find((item) => item.sampleId === qcSelectedId);
                      if (!sample) return null;
                      return (
                        <div className="vs-help" style={{ marginTop: "0.75rem", display: "grid", gap: "0.35rem" }}>
                          <div><strong>ID:</strong> {sample.sampleId}</div>
                          <div><strong>Category:</strong> {sample.categoryName}</div>
                          <div><strong>Kind:</strong> {sample.mediaKind}</div>
                          <div><strong>SHA-256:</strong> <code style={{ wordBreak: "break-all" }}>{sample.measuredSha256 || sample.expectedSha256}</code></div>
                          <div><strong>Hash match:</strong> {sample.hashMatchesExpected === false ? "MISMATCH — re-probe required" : sample.hashMatchesExpected ? "matches care evidence" : "n/a"}</div>
                          <div><strong>Layer A:</strong> {sample.layerA ? JSON.stringify(sample.layerA) : "not probed"}</div>
                          <div><strong>Layer B:</strong> {sample.layerB ? `audio=${String(sample.layerB.audioPresent)} video=${String(sample.layerB.videoPresent)}` : "not probed"}</div>
                          <div><strong>Status:</strong> {sample.qualityVerified ? "QUALITY VERIFIED (this hash only)" : sample.persistedReview?.invalidated ? "prior review invalidated" : sample.persistedReview?.decision || "awaiting human"}</div>
                          <p>{sample.honesty}</p>
                        </div>
                      );
                    })()}
                  </div>
                  <div>
                    {qcSamples.find((item) => item.sampleId === qcSelectedId)?.available ? (
                      <video
                        key={qcSelectedId}
                        controls
                        preload="metadata"
                        src={`${base}/video-qc/${qcSamples.find((item) => item.sampleId === qcSelectedId)?.mediaUrl || ""}`}
                        style={{ width: "100%", maxHeight: 280, background: "#0f172a" }}
                      />
                    ) : (
                      <p className="vs-help">Sample media file is not available on this host.</p>
                    )}
                  </div>
                </div>
                <div className="mt-4 space-y-2">
                  <p className="vs-help"><strong>Human checklist</strong> — pass / fail / not evaluated</p>
                  {qcChecklist.map((item, index) => (
                    <label key={item.gateId} className={labelClass}>
                      {item.label}{item.required ? " *" : ""}
                      <select
                        className={inputClass}
                        value={item.result}
                        onChange={(event) => {
                          const result = event.target.value as "pass" | "fail" | "not_evaluated";
                          setQcChecklist((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, result } : row)));
                        }}
                      >
                        <option value="not_evaluated">Not evaluated</option>
                        <option value="pass">Pass</option>
                        <option value="fail">Fail</option>
                      </select>
                    </label>
                  ))}
                  <label className={labelClass}>Reviewer identity<input className={inputClass} value={qcReviewer} onChange={(event) => setQcReviewer(event.target.value)} placeholder="Your name" /></label>
                  <label className={labelClass}>Review evidence notes<textarea className={inputClass} rows={3} value={qcNotes} onChange={(event) => setQcNotes(event.target.value)} placeholder="What you inspected (required, ≥12 characters)" /></label>
                  <label className={labelClass}>Decision
                    <select className={inputClass} value={qcDecision} onChange={(event) => setQcDecision(event.target.value as typeof qcDecision)}>
                      <option value="incomplete">Incomplete</option>
                      <option value="reject">Reject</option>
                      <option value="approve">Approve (only if all required gates pass)</option>
                    </select>
                  </label>
                  <button type="button" className="vs-btn vs-btn-primary" disabled={qcSubmitting || !qcSelectedId} onClick={() => void submitLayerCReview()}>
                    {qcSubmitting ? "Saving review…" : "Save Layer C review"}
                  </button>
                </div>
              </section>
            )}

            {(studioNav === "jobs" || studioNav === "export") && (
            <>
              <section className="vs-panel">
                <h2>Category quality scorecard</h2>
                <p className="vs-help">Executable Q-* gates. Empty probe = incomplete evidence (not Quality Verified). Use <strong>Layer C review</strong> for human verification of Wan samples.</p>
                <button type="button" className="vs-btn" style={{ marginTop: "0.5rem" }} onClick={runCategoryScorecardPreview}>Preview scorecard for {productionCategoryId}</button>
                {categoryScorecardSummary ? <p className="vs-help" style={{ marginTop: "0.5rem" }}>{categoryScorecardSummary}</p> : null}
              </section>
              <section className="vs-panel">
                <h2>Preflight quality check</h2>
                <p className="vs-help">{qualityReport.summary}</p>
                <p className="vs-help" style={{ marginTop: "0.35rem" }}>{qualityReport.blockingErrors} errors · {qualityReport.warnings} warnings · {qualityReport.infos} notes · Conventional path {qualityReport.canRequestConventionalRender ? "ready" : "blocked"}</p>
                <ul className="vs-help" style={{ marginTop: "0.65rem", paddingLeft: "1.1rem", maxHeight: "10rem", overflow: "auto" }}>
                  {qualityReport.findings.slice(0, 12).map((item) => (
                    <li key={item.id} style={{ color: item.severity === "error" ? "#fda4af" : item.severity === "warning" ? "#fcd34d" : undefined }}>
                      <strong>[{item.severity}]</strong> {item.message}
                      {item.action ? <div>Fix: {item.action}</div> : null}
                    </li>
                  ))}
                </ul>
              </section>
              <section className="vs-panel">
                <h2>Export &amp; render jobs</h2>
                <p className="vs-help">Conventional FFmpeg assembly. Preview appears above when an export asset exists. {hasActiveRender ? "A render is active in this workspace." : "Queue an export after saving scenes."}</p>
                {latestExport && (
                  <p className="vs-help" style={{ marginTop: "0.55rem" }}>
                    Latest export ready · <a href={`${base}/assets/${encodeURIComponent(latestExport.id)}/content`} download className="vs-mini">Download MP4</a>
                  </p>
                )}
                <div style={{ marginTop: "0.75rem", display: "grid", gap: "0.45rem" }}>
                  {(editor.renderJobs ?? []).length === 0 ? <p className="vs-help">No render jobs yet for this project.</p> : (editor.renderJobs ?? []).map((job) => (
                    <div key={job.id} className="vs-scene-card">
                      <strong>{job.targetResolution}</strong> · {job.status.replaceAll("_", " ")} · {job.progress}%
                      {job.reelId && <div className="vs-help">Reel {job.reelId}</div>}
                      {job.errorMessage && <div className="vs-help" style={{ color: "#fda4af" }}>{job.errorMessage}</div>}
                      <div className="vs-scene-actions" style={{ marginTop: "0.35rem" }}>
                        {(job.status === "FAILED" || job.status === "CANCELLED") && <button type="button" className="vs-mini" onClick={() => void changeJob(job, "retry")}>Retry</button>}
                        {["QUEUED", "RUNNING", "RETRY_WAIT"].includes(job.status) && !job.cancelRequestedAt && <button type="button" className="vs-mini vs-mini-danger" onClick={() => void changeJob(job, "cancel")}>Cancel</button>}
                        {job.outputAssetId && <a className="vs-mini" href={`${base}/assets/${encodeURIComponent(job.outputAssetId)}/content`} download>Download</a>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
              <section className="vs-panel">
                <h2>AI video generation requests</h2>
                <p className="vs-help">{aiGeneration?.message ?? "No AI video backend adapter is configured (owned GPU/Wan worker preferred). Requests stay WAITING_FOR_PROVIDER and never invent media. FFmpeg Export MP4 is separate."}</p>
                <p className="vs-help" style={{ marginTop: "0.35rem" }}>{speechProbeMessage || "Speech probe pending."}</p>
                <button type="button" disabled={!editor.id || requestingGeneration || generatingVideo} onClick={() => void requestAiGeneration()} className="vs-btn vs-btn-accent" style={{ marginTop: "0.75rem" }}>{requestingGeneration ? "Recording request…" : aiGenerateReady ? "Request AI generation" : "Record AI generation request (gated)"}</button>
                <p className="vs-help" style={{ marginTop: "0.45rem" }}>Prefer Create → <strong>Generate</strong> for the full prepare → save → generate path.</p>
                <div style={{ marginTop: "0.75rem", display: "grid", gap: "0.45rem" }}>
                  {generationJobs.map((job) => (
                    <div key={job.id} className="vs-scene-card">
                      <strong>{job.mode}</strong> · {job.status.replaceAll("_", " ")} · {job.progress}%
                      {job.errorMessage && <div className="vs-help" style={{ color: "#fda4af" }}>{job.errorMessage}</div>}
                      <div className="vs-scene-actions" style={{ marginTop: "0.35rem" }}>
                        {(job.status === "FAILED" || job.status === "WAITING_FOR_PROVIDER") && <button type="button" className="vs-mini" onClick={() => void changeGenerationJob(job, "retry")}>Retry</button>}
                        {["WAITING_FOR_PROVIDER", "QUEUED", "RUNNING", "RETRY_WAIT"].includes(job.status) && !job.cancelRequestedAt && <button type="button" className="vs-mini vs-mini-danger" onClick={() => void changeGenerationJob(job, "cancel")}>Cancel</button>}
                        {job.status === "SUCCEEDED" && job.outputAssetId && <>
                          <a className="vs-mini" href={`${base}/assets/${encodeURIComponent(job.outputAssetId)}/content`} target="_blank" rel="noreferrer">Preview clip</a>
                          <button type="button" className="vs-mini" disabled={!editor.scenes[activeSceneIndex]} onClick={() => {
                            if (!editor.scenes[activeSceneIndex]) return;
                            updateScene(activeSceneIndex, { assetReference: job.outputAssetId!, sourceAudioEnabled: true });
                            setPreviewAssetId(job.outputAssetId!);
                            setPreviewMode("storyboard");
                            setNotice(`Generated clip placed on scene ${String(activeSceneIndex + 1).padStart(2, "0")}. Save, then Export MP4 to assemble the full video.`);
                          }}>Use on scene {String(activeSceneIndex + 1).padStart(2, "0")}</button>
                        </>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
              {usageSummary && (
                <section className="vs-panel">
                  <h2>Usage ledger</h2>
                  <p className="vs-help">Provider-neutral unit reservations for renders and generation. Not a payment system.</p>
                  <p className="vs-help" style={{ marginTop: "0.65rem" }}>Reserved {usageSummary.reserved} · Settled {usageSummary.settled} · Refunded {usageSummary.refunded}</p>
                </section>
              )}
            </>
            )}

          </form>

          <div className="vs-stage">
            <div className="vs-preview" aria-label="Program monitor">
              {previewMode === "export" && latestExport ? (
                <video
                  ref={exportPreviewRef}
                  controls
                  preload="metadata"
                  src={`${base}/assets/${encodeURIComponent(latestExport.id)}/content`}
                  onTimeUpdate={(event) => {
                    const time = event.currentTarget.currentTime;
                    if (Number.isFinite(time)) setPlayheadSeconds(clampPlayheadSeconds(time, multiTrack.totalSeconds));
                  }}
                />
              ) : activeSceneIsVideo && activeSceneAsset ? (
                <video
                  key={activeSceneAsset.id}
                  ref={compositionVideoRef}
                  playsInline
                  preload="metadata"
                  src={`${base}/assets/${encodeURIComponent(activeSceneAsset.id)}/content`}
                  onLoadedMetadata={() => seekTimeline(playheadSeconds)}
                />
              ) : activeSceneIsImage && activeSceneAsset ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  alt={activeScene?.title || "Scene"}
                  className="vs-monitor-still"
                  src={`${base}/assets/${encodeURIComponent(activeSceneAsset.id)}/content`}
                />
              ) : (
                <div className="vs-preview-empty" role="status">
                  <strong>{editor.aspectRatio} · {editor.exportResolution}</strong>
                  <p>
                    {hasStoryboardMedia
                      ? "Scrub the timeline or press Play."
                      : "Your preview will appear here after you create a storyboard."}
                  </p>
                  {loading ? <p>Loading workspace…</p> : null}
                </div>
              )}
              {overlayAtPlayhead.visible && editor.brandingSettings.logoReference ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  alt=""
                  className="vs-overlay-ghost"
                  src={`${base}/assets/${encodeURIComponent(editor.brandingSettings.logoReference)}/content`}
                  style={{
                    left: `${overlayAtPlayhead.positionX * 100}%`,
                    top: `${overlayAtPlayhead.positionY * 100}%`,
                    opacity: overlayAtPlayhead.opacity,
                  }}
                />
              ) : null}
            </div>
            <div className="vs-transport" role="toolbar" aria-label="Playback">
              <button type="button" className="vs-btn" onClick={() => {
                const { starts } = previewSceneStarts(editor.scenes);
                const prev = Math.max(0, activeSceneIndex - 1);
                seekTimeline(starts[prev] || 0);
              }}>Prev</button>
              <button type="button" className="vs-btn vs-btn-primary" disabled={multiTrack.totalSeconds <= 0} onClick={() => togglePlayback()}>
                {isPlaying ? "Pause" : "Play"}
              </button>
              <button type="button" className="vs-btn" onClick={() => { stopPlayback(); seekTimeline(0); }}>Stop</button>
              <button type="button" className="vs-btn" onClick={() => {
                const { starts } = previewSceneStarts(editor.scenes);
                const next = Math.min(editor.scenes.length - 1, activeSceneIndex + 1);
                seekTimeline(starts[next] || 0);
              }}>Next</button>
              <span className="vs-transport-time">{playheadSeconds.toFixed(1)}s / {multiTrack.totalSeconds.toFixed(1)}s · Scene {String(activeSceneIndex + 1).padStart(2, "0")}</span>
              <span className="vs-transport-modes">
                <button type="button" className="vs-mini" data-active={previewMode === "storyboard" ? "true" : undefined} onClick={() => { stopPlayback(); setPreviewMode("storyboard"); }}>Storyboard</button>
                <button type="button" className="vs-mini" disabled={!latestExport} data-active={previewMode === "export" ? "true" : undefined} onClick={() => { stopPlayback(); setPreviewMode("export"); }}>MP4 preview</button>
              </span>
            </div>
          </div>
          </div>

          <div className="vs-timeline" aria-label="Timeline">
            <div className="vs-timeline-meta">
              <span>
                {multiTrack.totalSeconds.toFixed(0)}s on timeline
                {" · "}target {sceneTimeline.targetDurationSeconds}s
                {sceneTimeline.overrunSeconds
                  ? ` · ${sceneTimeline.overrunSeconds}s over`
                  : sceneTimeline.remainingSeconds
                    ? ` · ${sceneTimeline.remainingSeconds}s free`
                    : ""}
                {" · "}at {playheadSeconds.toFixed(1)}s
              </span>
              <button
                type="button"
                className="vs-mini"
                onClick={() => seekTimeline(snapPlayheadToNearestSceneStart(editor.scenes, playheadSeconds))}
              >
                Snap to scene
              </button>
              <label className="vs-timeline-zoom">Zoom
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.25}
                  value={timelineZoom}
                  onChange={(event) => {
                    const zoom = Number(event.target.value);
                    setTimelineZoom(zoom);
                    patchTimelineSettings({ zoom });
                  }}
                  aria-label="Timeline zoom"
                />
              </label>
            </div>
            <div
              className="vs-track-scroll"
              onClick={(event) => {
                const target = event.currentTarget;
                const bounds = target.getBoundingClientRect();
                const x = event.clientX - bounds.left + target.scrollLeft;
                const ratio = Math.min(1, Math.max(0, x / Math.max(1, target.scrollWidth)));
                seekTimeline(playheadFromClickRatio(ratio, multiTrack.totalSeconds));
              }}
            >
              <div className="vs-ruler" style={{ width: `${timelineZoom * 100}%` }}>
                {Array.from({ length: Math.min(24, Math.max(2, Math.ceil(multiTrack.totalSeconds / 5)) + 1) }, (_, tick) => {
                  const at = tick * 5;
                  const left = (at / Math.max(1, multiTrack.totalSeconds)) * 100;
                  return <div key={tick} className="vs-ruler-tick" style={{ left: `${left}%` }}><span>{at}s</span></div>;
                })}
                <div className="vs-playhead" style={{ left: `${(playheadSeconds / Math.max(1, multiTrack.totalSeconds)) * 100}%` }} />
              </div>
              {!musicWaveform ? (
                <div className="vs-track">
                  <div className="vs-track-name">music</div>
                  <div className="vs-timeline-empty vs-timeline-empty-row">
                    <span>No music yet — optional bed for export.</span>
                  </div>
                </div>
              ) : (
                <div className="vs-track">
                  <div className="vs-track-name">music</div>
                  <div
                    className="vs-track-lane vs-waveform-lane"
                    style={{ width: `${timelineZoom * 100}%`, height: 36, position: "relative" }}
                    onClick={(event) => {
                      event.stopPropagation();
                      const bounds = event.currentTarget.getBoundingClientRect();
                      const ratio = Math.min(1, Math.max(0, (event.clientX - bounds.left) / Math.max(1, bounds.width)));
                      const mediaSeconds = scrubWaveformToSeconds(musicWaveform, ratio);
                      const timelineSeconds = musicWaveform.durationSeconds > 0
                        ? (mediaSeconds / musicWaveform.durationSeconds) * multiTrack.totalSeconds
                        : mediaSeconds;
                      seekTimeline(timelineSeconds);
                    }}
                    role="slider"
                    aria-valuemin={0}
                    aria-valuemax={multiTrack.totalSeconds}
                    aria-valuenow={playheadSeconds}
                    aria-label="Music waveform scrubber"
                    tabIndex={0}
                  >
                    <svg width="100%" height="36" viewBox={`0 0 320 36`} preserveAspectRatio="none" aria-hidden="true">
                      <path d={waveformSvgPath(musicWaveform.peaks, 320, 36)} fill="#94a3b8" opacity={0.85} />
                      <rect
                        x={(peakIndexAtSeconds(musicWaveform, playheadSeconds * (musicWaveform.durationSeconds / Math.max(1, multiTrack.totalSeconds))) / Math.max(1, musicWaveform.peaks.length)) * 320}
                        y={0}
                        width={2}
                        height={36}
                        fill="#0f172a"
                      />
                    </svg>
                  </div>
                  {waveformHonesty ? <p className="vs-help" style={{ margin: "0.25rem 0 0" }}>{waveformHonesty}</p> : null}
                </div>
              )}
              {visibleTimelineTracks.map((track) => {
                const clips = multiTrack.clips.filter((clip) => clip.track === track);
                return (
                  <div key={track} className="vs-track">
                    <div className="vs-track-name">{track}</div>
                    {track === "video" && clips.length === 0 ? (
                      <p className="vs-timeline-empty">
                        No clip on timeline yet — add media from the library.
                      </p>
                    ) : (
                      <div className="vs-track-lane" style={{ width: `${timelineZoom * 100}%` }}>
                        <div className="vs-playhead" style={{ left: `${(playheadSeconds / Math.max(1, multiTrack.totalSeconds)) * 100}%` }} />
                        {clips.map((clip) => (
                          <div key={clip.id} title={clip.label} className="vs-clip" style={{ width: `${Math.max(4, (clip.endSeconds - clip.startSeconds) / Math.max(1, multiTrack.totalSeconds) * 100)}%` }}>{clip.label.slice(0, 14)}</div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <aside className="vs-inspector" aria-label="Inspector">
          <p className="vs-rail-label">Media library</p>
          <div
            className="vs-media-dropzone"
            data-active={mediaDropActive ? "true" : undefined}
            data-busy={uploading ? "true" : undefined}
            onDragEnter={onMediaLibraryDragEnter}
            onDragLeave={onMediaLibraryDragLeave}
            onDragOver={onMediaLibraryDragOver}
            onDrop={onMediaLibraryDrop}
          >
            <p className="vs-media-dropzone-title">{mediaDropActive ? "Drop files to upload" : "Add your media"}</p>
            <p className="vs-help" style={{ margin: "0.2rem 0 0.65rem" }}>
              Photos, video clips, or music files
            </p>
            <div className="vs-media-dropzone-actions">
              <button
                type="button"
                className="vs-btn"
                disabled={uploading}
                onClick={() => mediaFileInputRef.current?.click()}
              >
                {uploading ? "Uploading…" : "Upload media"}
              </button>
              <button
                type="button"
                className="vs-btn vs-btn-primary"
                disabled={uploading}
                onClick={() => musicFileInputRef.current?.click()}
              >
                Add music
              </button>
            </div>
            <input
              ref={mediaFileInputRef}
              type="file"
              accept={MEDIA_LIBRARY_ACCEPT}
              multiple
              disabled={uploading}
              className="sr-only"
              onChange={(event) => {
                void ingestLibraryFiles(event.currentTarget.files);
                event.currentTarget.value = "";
              }}
            />
            <input
              ref={musicFileInputRef}
              type="file"
              accept="audio/mpeg,audio/wav,audio/ogg,audio/flac,audio/mp4,audio/x-m4a,audio/aac,audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
              disabled={uploading}
              className="sr-only"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void uploadAsset(file, { attachAsMusic: true });
              }}
            />
            {musicAssetId ? (
              <div className="vs-music-attached" role="status">
                <span>
                  Music bed: <strong>{assets.find((asset) => asset.id === musicAssetId)?.originalName || "Attached"}</strong>
                </span>
                <button type="button" className="vs-mini" onClick={clearMusicBed}>Clear</button>
              </div>
            ) : null}
          </div>
          <div className="vs-inspector-media">
            {inspectorMediaGroups.length === 0 ? (
              <p className="vs-help">Your uploaded media will appear here.</p>
            ) : inspectorMediaGroups.map((group) => {
              const expanded = Boolean(expandedLibraryGroups[group.key]);
              const primary = group.latest;
              const isImage = primary.mimeType.startsWith("image/");
              const isVideo = primary.mimeType.startsWith("video/");
              const isAudio = primary.mimeType.startsWith("audio/");
              const isActiveMusic = isAudio && musicAssetId === primary.id;
              const placeAsset = (asset: VideoAsset) => {
                if (asset.mimeType.startsWith("audio/")) {
                  attachMusicBed(asset);
                  return;
                }
                if (!editor.scenes.length) {
                  setNotice("Add a storyboard scene first, then place media.");
                  return;
                }
                const videoSource = asset.mimeType.startsWith("video/");
                updateScene(activeSceneIndex, {
                  assetReference: asset.id,
                  ...(videoSource ? {} : { sourceAudioEnabled: false, sourceStartSeconds: 0, sourceEndSeconds: null }),
                });
                setPreviewAssetId(asset.id);
                setPreviewMode("storyboard");
                setNotice(`Placed “${friendlyMediaLabel(asset)}” on scene ${String(activeSceneIndex + 1).padStart(2, "0")}.`);
              };
              return (
                <div key={group.key} className="vs-asset-group">
                  <button
                    type="button"
                    className="vs-asset-row vs-asset-row-btn"
                    data-music={isActiveMusic ? "true" : undefined}
                    onClick={() => placeAsset(primary)}
                    title={isAudio ? "Attach as timeline music bed" : `Place latest on scene ${activeSceneIndex + 1}`}
                  >
                    {isImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        alt=""
                        className="vs-asset-thumb"
                        src={`${base}/assets/${encodeURIComponent(primary.id)}/content`}
                      />
                    ) : (
                      <span className="vs-asset-thumb vs-asset-thumb-ph" aria-hidden>
                        {isVideo ? "VID" : isAudio ? "MUSIC" : "FILE"}
                      </span>
                    )}
                    <span className="vs-asset-meta">
                      <strong>{group.label}</strong>
                      <span className="vs-help">
                        {group.items.length > 1 ? `${group.items.length} versions · ` : ""}
                        {isImage ? "still" : isVideo ? "clip" : isAudio ? "music" : "file"}
                        {" · "}
                        {isAudio ? (isActiveMusic ? "on music track" : "click to use as music") : "click to place"}
                      </span>
                    </span>
                    {group.items.length > 1 ? (
                      <span className="vs-asset-count" aria-label={`${group.items.length} versions`}>×{group.items.length}</span>
                    ) : null}
                  </button>
                  {group.items.length > 1 ? (
                    <button
                      type="button"
                      className="vs-mini vs-asset-expand"
                      onClick={() => setExpandedLibraryGroups((current) => ({ ...current, [group.key]: !expanded }))}
                    >
                      {expanded ? "Hide older" : "Show older"}
                    </button>
                  ) : null}
                  {expanded ? group.items.slice(1).map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      className="vs-asset-row vs-asset-row-btn vs-asset-row-nested"
                      onClick={() => placeAsset(asset)}
                    >
                      {asset.mimeType.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt=""
                          className="vs-asset-thumb"
                          src={`${base}/assets/${encodeURIComponent(asset.id)}/content`}
                        />
                      ) : (
                        <span className="vs-asset-thumb vs-asset-thumb-ph" aria-hidden>
                          {asset.mimeType.startsWith("audio/") ? "MUSIC" : "…"}
                        </span>
                      )}
                      <span className="vs-asset-meta">
                        <strong>{friendlyMediaLabel(asset)}</strong>
                        <span className="vs-help">{new Date(asset.createdAt).toLocaleString()}</span>
                      </span>
                    </button>
                  )) : null}
                </div>
              );
            })}
          </div>

          <p className="vs-rail-label">Storyboard</p>
          <p className="vs-help" style={{ marginBottom: "0.45rem" }}>
            Click a card to seek. Press-and-drag the ⋮⋮ handle onto another scene (or tap ↑↓) to reorder.
          </p>
          <div className="vs-storyboard-list">
            {editor.scenes.length === 0 ? (
              <p className="vs-help">No scenes yet — Generate from Create to build a storyboard.</p>
            ) : editor.scenes.map((scene, index) => (
            <article
              key={`scene-${index}-${scene.title}-${scene.durationSeconds}`}
              className="vs-scene-card"
              data-scene-index={index}
              data-active={index === activeSceneIndex ? "true" : "false"}
              data-dragging={dragSceneIndex === index ? "true" : undefined}
              data-drop-target={dragSceneOverIndex === index && dragSceneIndex !== null && dragSceneIndex !== index ? "true" : undefined}
              draggable
              onClick={() => {
                if (scenePointerDragRef.current || dragSceneFromRef.current !== null) return;
                const { starts } = previewSceneStarts(editor.scenes);
                stopPlayback();
                seekTimeline(starts[index] || 0);
                setPreviewMode("storyboard");
              }}
              onDragStart={(event) => {
                const target = event.target as HTMLElement | null;
                if (scenePointerDragRef.current || target?.closest?.(".vs-scene-drag") || target?.closest?.(".vs-scene-reorder")) {
                  event.preventDefault();
                  return;
                }
                onSceneCardDragStart(event, index);
              }}
              onDragOver={(event) => onSceneCardDragOver(event, index)}
              onDrop={(event) => onSceneCardDrop(event, index)}
              onDragEnd={() => {
                if (!scenePointerDragRef.current) clearSceneDragState();
              }}
            >
              <div className="vs-scene-card-head">
                <span
                  className="vs-scene-drag"
                  role="button"
                  tabIndex={0}
                  title="Drag to reorder"
                  aria-label={`Drag to reorder scene ${index + 1}`}
                  onClick={(event) => event.stopPropagation()}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowUp") {
                      event.preventDefault();
                      event.stopPropagation();
                      moveScene(index, -1);
                    } else if (event.key === "ArrowDown") {
                      event.preventDefault();
                      event.stopPropagation();
                      moveScene(index, 1);
                    }
                  }}
                  onPointerDown={(event) => onSceneHandlePointerDown(event, index)}
                >
                  ⋮⋮
                </span>
                <strong className="vs-scene-card-title">{String(index + 1).padStart(2, "0")} · {scene.title || "Untitled"}</strong>
                <div className="vs-scene-reorder" role="group" aria-label={`Reorder scene ${index + 1}`}>
                  <button
                    type="button"
                    className="vs-mini"
                    disabled={index === 0}
                    title="Move up"
                    aria-label={`Move scene ${index + 1} up`}
                    onClick={(event) => { event.stopPropagation(); moveScene(index, -1); }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="vs-mini"
                    disabled={index >= editor.scenes.length - 1}
                    title="Move down"
                    aria-label={`Move scene ${index + 1} down`}
                    onClick={(event) => { event.stopPropagation(); moveScene(index, 1); }}
                  >
                    ↓
                  </button>
                </div>
              </div>
              <div className="vs-help">
                {scene.durationSeconds}s ·{" "}
                {scene.assetReference
                  ? "clip ready"
                  : scene.visualDirection?.trim()
                    ? scene.visualDirection
                    : "No clip yet — add media from the library"}
              </div>
            </article>
          ))}
          </div>

          <p className="vs-rail-label">Versions</p>
          {!editor.id ? <p className="vs-help">Save to start version history.</p> : versionsLoading ? <p className="vs-help">Loading…</p> : versions.length === 0 ? <p className="vs-help">No versions yet.</p> : versions.map((version) => (
            <article key={version.id} className="vs-scene-card">
              <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
                <div><strong>v{version.versionNumber}</strong><div className="vs-help">{new Date(version.createdAt).toLocaleString()}</div></div>
                <button type="button" className="vs-mini" disabled={Boolean(restoringVersionId)} onClick={() => void restoreVersion(version)}>{restoringVersionId === version.id ? "…" : "Restore"}</button>
              </div>
            </article>
          ))}
        </aside>
      </div>

      <footer className="vs-footer-note">
        <span className="vs-footer-primary">
          {provider?.configured ? "Ready" : "Checking renderer…"}
        </span>
        <button
          type="button"
          className="vs-footer-link"
          aria-label="Open job status"
          onClick={() => { setStudioNav("jobs"); setToolsChatMode("tools"); }}
        >
          Job status
        </button>
        <details className="vs-footer-details">
          <summary>System details</summary>
          <p>
            {provider?.configured ? provider.label : "Renderer status pending"}
            {" · "}
            {aiFooterStatus}
            {researchStatusMessage ? ` · ${researchStatusMessage}` : ""}
          </p>
        </details>
      </footer>
    </div>
  </div>;
}
