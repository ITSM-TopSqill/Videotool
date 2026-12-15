import {
  getVideoProductionCategory,
  listVideoProductionCategories,
  type VideoProductionCategoryId,
  VIDEO_PRODUCTION_CATEGORIES,
} from "./production-categories";
import {
  categoryAudioRequirements,
  categoryCharacters,
  categoryPurpose,
  categoryRequiredAssets,
  categoryVisualStyle,
  getCategorySceneBeats,
} from "./production-scene-templates";
import { VIDEO_CREATION_MODES } from "@/features/ai-video/modes";
import { discoverVideoGenerationProvider, resolveConfiguredVideoGenerationStatus } from "@/features/ai-video/provider-registry";
import { resolveSpeechCapabilityStatus } from "@/features/ai-speech/registry";
import { resolveAsrCapabilityStatus } from "@/features/ai-asr/registry";
import { resolvePresenterCapabilityStatus } from "@/features/ai-presenter/registry";

import type { MediaUnderstandingReport, SelectedMediaItem } from "./media-roles";
import { recommendProductionQuality } from "./quality-recommendations";
import { categoryWorkflowStatusSummary } from "./category-workflows";
import { describeProductionEngine, validateCustomWorkflowRequirements } from "./production-engine";
import {
  emptyReferencePacks,
  validateCategoryPanelSettings,
  type CategoryPanelSettings,
  type ProductionReferencePacks,
} from "./reference-packs";

export type ProductionPlannerInput = {
  description: string;
  preferredCategoryId?: string;
  language?: string;
  targetDurationSeconds?: number;
  audienceHint?: string;
  platformHint?: string;
  aspectRatio?: string;
  selectedMedia?: SelectedMediaItem[];
  understanding?: MediaUnderstandingReport | null;
  qualityPreference?: "HD" | "FULL_HD" | "UHD_4K" | "BEST_AVAILABLE" | null;
  enhancedPrompt?: string;
  /** Optional project reference packs (characters/speakers/products/brands). */
  referencePacks?: ProductionReferencePacks | null;
  /** Optional category-specific panel fields (hooks, CTA, chapters, etc.). */
  categoryPanelSettings?: CategoryPanelSettings | null;
};

export type SceneGenerationStatus =
  | "not_requested"
  | "conventional_only"
  | "waiting_for_provider"
  | "unavailable"
  | "queued"
  | "running"
  | "succeeded"
  | "failed";

export type ProductionPlanScene = {
  index: number;
  title: string;
  narration: string;
  visualDirection: string;
  estimatedSeconds: number;
  suggestedMode: string;
  sourceAssetIds: string[];
  mainSubject: string;
  characterReferences: string[];
  scenePurpose: string;
  sceneDescription: string;
  sceneSpecificPrompt: string;
  cameraMovement: string;
  lightingComposition: string;
  audioRequirements: string;
  transition: string;
  compatibleEngine: string;
  generationStatus: SceneGenerationStatus;
};

export type ProductionPlan = {
  productionType: VideoProductionCategoryId;
  productionTypeName: string;
  subtype: string;
  purpose: string;
  targetAudience: string;
  distributionPlatform: string;
  durationSeconds: number;
  aspectRatio: string;
  resolution: string;
  visualStyle: string;
  genre: string;
  narrativeStructure: string;
  sceneCount: number;
  charactersAndPresenters: string[];
  voiceAndLanguage: string;
  audioRequirements: string[];
  musicRequirements: string[];
  subtitlesAndCaptions: string;
  requiredSourceAssets: string[];
  brandIdentityNotes: string;
  editingComplexity: "light" | "moderate" | "complex";
  estimatedGenerationCostNote: string;
  appropriateEngines: Array<{ id: string; role: string; available: boolean; limitation?: string }>;
  recommendedCreationMode: string;
  brief: string;
  script: string;
  storyboard: ProductionPlanScene[];
  assetRequirements: string[];
  workflowSteps: string[];
  qualityRecommendation?: ReturnType<typeof recommendProductionQuality>;
  selectedMedia?: SelectedMediaItem[];
  approvalRequiredBeforeSpend: true;
  honesty: {
    planIsEditable: true;
    expensiveJobsRequireExplicitApproval: true;
    unsupportedEnginesNotClaimedReady: true;
  };
  warnings: string[];
};

const KEYWORDS: Array<{ categoryId: VideoProductionCategoryId; patterns: RegExp[] }> = [
  { categoryId: "cinematic-movie", patterns: [/film|cinematic|trailer|teaser|movie|music video|documentary film/i] },
  { categoryId: "animation-cartoons", patterns: [/animat|cartoon|anime|motion graphic|explainer cartoon|character sheet/i] },
  { categoryId: "podcasts-conversations", patterns: [/podcast|panel discussion|conversation|audio.?to.?video|multi.?speaker/i] },
  { categoryId: "interviews-presenters", patterns: [/interview|presenter|avatar|talking head|executive message|testimonial|virtual host/i] },
  { categoryId: "product-project-demos", patterns: [/demo|walkthrough|tutorial|screen.?record|software|app showcase|website demo|step.?by.?step/i] },
  { categoryId: "marketing-advertising", patterns: [/ad(vert)?|commercial|marketing|promo|launch video|cta|brand film|real estate/i] },
  { categoryId: "documentary-educational", patterns: [/documentary|lesson|course|training|educational|scientific|historical|explainer/i] },
  { categoryId: "social-creator", patterns: [/reel|short|tiktok|youtube|vlog|story|vertical|creator|highlight clip/i] },
];

function inferCategory(description: string, preferred?: string): VideoProductionCategoryId {
  if (preferred && getVideoProductionCategory(preferred)) return preferred as VideoProductionCategoryId;
  for (const rule of KEYWORDS) {
    if (rule.patterns.some((pattern) => pattern.test(description))) return rule.categoryId;
  }
  return "custom-production";
}

function inferAspectRatio(description: string, categoryId: VideoProductionCategoryId) {
  if (/vertical|reel|short|tiktok|stories|9:?16/i.test(description)) return "9:16";
  if (/square|1:?1|feed/i.test(description)) return "1:1";
  const category = getVideoProductionCategory(categoryId)!;
  return category.preferredAspectRatios[0] || "16:9";
}

function inferDuration(description: string, categoryId: VideoProductionCategoryId, requested?: number) {
  const category = getVideoProductionCategory(categoryId)!;
  if (requested && Number.isFinite(requested)) {
    return Math.min(category.typicalDurationSeconds.max, Math.max(category.typicalDurationSeconds.min, Math.round(requested)));
  }
  const secondsMatch = description.match(/(\d+)\s*(s|sec|secs|seconds)\b/i);
  if (secondsMatch) return Math.min(category.typicalDurationSeconds.max, Math.max(5, Number(secondsMatch[1])));
  const minuteMatch = description.match(/(\d+)\s*(m|min|mins|minutes)\b/i);
  if (minuteMatch) return Math.min(category.typicalDurationSeconds.max, Math.max(30, Number(minuteMatch[1]) * 60));
  if (categoryId === "social-creator" || categoryId === "marketing-advertising") return 30;
  if (categoryId === "podcasts-conversations") return 600;
  if (categoryId === "cinematic-movie") return 90;
  return Math.min(120, category.typicalDurationSeconds.max);
}

function assetsForScene(selected: SelectedMediaItem[] | undefined, sceneIndex0: number) {
  if (!selected?.length) return [] as string[];
  const assigned = selected.filter((item) => (item.sceneIndexes || []).includes(sceneIndex0)).map((item) => item.assetId);
  if (assigned.length) return assigned;
  // Distribute unassigned pool round-robin so every scene gets a reference when media exists.
  const pool = selected.map((item) => item.assetId);
  return pool.length ? [pool[sceneIndex0 % pool.length]] : [];
}

function subjectForScene(understanding: MediaUnderstandingReport | null | undefined, assetIds: string[], fallback: string) {
  const matches = (understanding?.items || []).filter((item) => assetIds.includes(item.assetId));
  const subjects = matches.flatMap((item) => item.mainSubjects);
  return subjects[0] || fallback;
}

function buildStoryboard(
  categoryId: VideoProductionCategoryId,
  description: string,
  durationSeconds: number,
  mode: string,
  selected?: SelectedMediaItem[],
  understanding?: MediaUnderstandingReport | null,
  enhancedPrompt?: string,
  compatibleEngine?: string,
): ProductionPlanScene[] {
  const templates = getCategorySceneBeats(categoryId, description);
  const userBeats = description
    .split(/[.!?\n]+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 16);
  const sceneCount = templates.length;
  const secondsEach = Math.max(3, Math.round(durationSeconds / sceneCount));
  const promptBase = (enhancedPrompt || description).slice(0, 240);
  return templates.map((template, index) => {
    const userLine = userBeats[index];
    const narration = (userLine || template.narrationHint).slice(0, 280);
    const sourceAssetIds = assetsForScene(selected, index);
    const mainSubject = subjectForScene(understanding, sourceAssetIds, "Primary subject");
    const engine = compatibleEngine || "ffmpeg-conventional";
    const generative = /wan|owned|fal|runway/i.test(engine);
    return {
      index: index + 1,
      title: template.title,
      narration,
      visualDirection: template.visualHint,
      estimatedSeconds: index === sceneCount - 1 ? Math.max(3, durationSeconds - secondsEach * (sceneCount - 1)) : secondsEach,
      suggestedMode: template.modeHint || mode,
      sourceAssetIds,
      mainSubject,
      characterReferences: sourceAssetIds,
      scenePurpose: template.title,
      sceneDescription: `${template.visualHint} Subject: ${mainSubject}.`,
      sceneSpecificPrompt: `Scene ${index + 1} (${template.title}): ${promptBase}. Keep ${mainSubject} consistent. ${template.visualHint}`,
      cameraMovement: /hook|establish|opening/i.test(template.title) ? "slow-push-in" : /close|cta|outro|tag/i.test(template.title) ? "hold-then-ease-out" : "motivated-move",
      lightingComposition: "Keep lighting direction consistent with prior scenes; expose for subject.",
      audioRequirements: categoryAudioRequirements(categoryId)[0] || "Optional narration",
      transition: index === 0 ? "cut" : "fade",
      compatibleEngine: engine,
      generationStatus: generative ? "waiting_for_provider" : "conventional_only",
    };
  });
}

function workflowFor(categoryId: VideoProductionCategoryId): string[] {
  const shared = [
    "Capture natural-language idea",
    "Detect production type / approve category",
    "Generate editable brief, script, storyboard",
    "Select assets and references",
    "Select engines by real capability matrix",
    "Approve plan before spend",
    "Generate or assemble scenes",
    "Edit on professional timeline",
    "Preview / quality inspect",
    "Export and archive",
  ];
  if (categoryId === "podcasts-conversations") {
    return ["Ingest conversation audio", "Optional ASR captions", "Multi-cam style edit", ...shared.slice(5)];
  }
  if (categoryId === "interviews-presenters") {
    return ["Lock presenter/avatar references", "Script dialogue", "Optional lip-sync when approved", ...shared.slice(4)];
  }
  if (categoryId === "product-project-demos") {
    return ["Collect screen/product assets", "Step script", "Narration + UI clarity check", ...shared.slice(4)];
  }
  return shared;
}

/**
 * Deterministic production planner (no paid LLM required).
 * Returns an editable plan for user approval before any expensive generation.
 */
export async function planVideoProduction(input: ProductionPlannerInput): Promise<ProductionPlan> {
  const description = (input.description || "").trim();
  if (!description || description.length < 12) {
    throw new Error("Describe the video you want in at least a short sentence so the planner can build a production brief.");
  }
  if (description.length > 8000) throw new Error("Keep the production description under 8000 characters.");

  const productionType = inferCategory(description, input.preferredCategoryId);
  const category = getVideoProductionCategory(productionType)!;
  const customValidation = validateCustomWorkflowRequirements({
    categoryId: productionType,
    modeIds: [...category.defaultModes],
    description,
    claimedCapabilities: /browser automation|auto screen record|dedicated animation|researched fact/i.test(description)
      ? [
          ...( /browser automation|auto screen record/i.test(description) ? ["browser automation"] : []),
          ...( /dedicated animation/i.test(description) ? ["dedicated animation"] : []),
          ...( /researched fact/i.test(description) ? ["researched fact"] : []),
        ]
      : [],
  });
  if (!customValidation.ok) {
    throw new Error(customValidation.errors.join(" "));
  }
  const durationSeconds = inferDuration(description, productionType, input.targetDurationSeconds);
  const aspectRatio = input.aspectRatio && ["9:16", "16:9", "1:1", "4:5", "3:2"].includes(input.aspectRatio)
    ? input.aspectRatio
    : inferAspectRatio(description, productionType);
  const recommendedCreationMode = category.defaultModes[0];
  const modeMeta = VIDEO_CREATION_MODES.find((mode) => mode.id === recommendedCreationMode);
  const provider = discoverVideoGenerationProvider();
  const providerStatus = resolveConfiguredVideoGenerationStatus();
  const [speech, asr, presenter] = await Promise.all([
    resolveSpeechCapabilityStatus(),
    resolveAsrCapabilityStatus(),
    Promise.resolve(resolvePresenterCapabilityStatus()),
  ]);

  const engines: ProductionPlan["appropriateEngines"] = [
    {
      id: provider?.id || "none",
      role: "Primary generative video (T2V/I2V where supported)",
      available: Boolean(provider && providerStatus.configured),
      limitation: provider
        ? providerStatus.configured
          ? `Max ${provider.capabilities.maxDurationSeconds}s; modes: ${provider.capabilities.modes.join(", ")}`
          : providerStatus.message
        : "No generative video adapter configured.",
    },
    {
      id: "ffmpeg-conventional",
      role: "Professional timeline assembly / fallback export",
      available: true,
    },
    {
      id: "speech-tts",
      role: "Voiceover / TTS",
      available: speech.configured,
      limitation: speech.configured ? undefined : speech.message,
    },
    {
      id: "asr",
      role: "Transcription / captions / highlights",
      available: asr.configured,
      limitation: asr.configured ? undefined : asr.message,
    },
    {
      id: "presenter-avatar",
      role: "Talking presenters / avatars",
      available: presenter.configured,
      limitation: presenter.configured ? undefined : presenter.message,
    },
  ];

  const compatibleEngine = provider && providerStatus.configured ? provider.id : "ffmpeg-conventional";
  const planDescription = (input.enhancedPrompt?.trim() || description);
  const storyboard = buildStoryboard(
    productionType,
    planDescription,
    durationSeconds,
    recommendedCreationMode,
    input.selectedMedia,
    input.understanding,
    input.enhancedPrompt,
    compatibleEngine,
  );
  const qualityRecommendation = recommendProductionQuality({
    preference: input.qualityPreference,
    aspectRatio,
  });
  const warnings: string[] = [];
  if (!providerStatus.configured) {
    warnings.push("Generative AI video is not live-approved. You can still edit the brief/storyboard and use conventional assembly.");
  }
  if (durationSeconds > (provider?.capabilities.maxDurationSeconds ?? 0) && providerStatus.configured) {
    warnings.push(
      `Requested duration ${durationSeconds}s exceeds the configured generative provider max (${provider?.capabilities.maxDurationSeconds}s). Multi-scene orchestration or conventional assembly will be required.`,
    );
  }
  if (/clone.*(voice|my voice)|voice clone/i.test(description)) {
    warnings.push("Voice cloning requires explicit consent and safeguards; it is not enabled by this planner.");
  }
  if (productionType === "animation-cartoons") {
    warnings.push("Dedicated animation backends are not verified; photoreal Wan TI2V is not an animation engine claim.");
  }
  if (productionType === "interviews-presenters" && !presenter.configured) {
    warnings.push("Avatar/presenter generation is gated until PRESENTER_PROVIDER_APPROVED.");
  }
  if (productionType === "podcasts-conversations" && !asr.configured) {
    warnings.push("Automatic podcast transcription/highlights stay blocked until ASR is approved; manual ranges remain available.");
  }

  const platform =
    input.platformHint?.trim()
    || (/tiktok/i.test(description) ? "TikTok"
      : /reel|instagram/i.test(description) ? "Instagram Reels"
        : /youtube short/i.test(description) ? "YouTube Shorts"
          : /youtube/i.test(description) ? "YouTube"
            : /podcast/i.test(description) ? "Podcast platforms + video companion"
              : aspectRatio === "9:16" ? "Vertical social"
                : "General web / presentation");

  const language = (input.language?.trim() || "en-IN").slice(0, 40);
  const visualStyle = categoryVisualStyle(productionType, description);
  const purpose = categoryPurpose(productionType, description, input.audienceHint);
  const packs = input.referencePacks || emptyReferencePacks();
  const panel = input.categoryPanelSettings || validateCategoryPanelSettings(null);
  const packNames = [
    ...packs.characters.map((entry) => `Character: ${entry.name}`),
    ...packs.speakers.map((entry) => `Speaker: ${entry.name}`),
    ...packs.presenters.map((entry) => `Presenter: ${entry.name}`),
    ...packs.products.map((entry) => `Product: ${entry.name}`),
    ...packs.brands.map((entry) => `Brand: ${entry.name}`),
  ];
  const characters = packNames.length ? packNames : categoryCharacters(productionType);
  const requiredSourceAssets = categoryRequiredAssets(productionType);
  const panelNotes = [
    panel.hookLine ? `Hook: ${panel.hookLine}` : "",
    panel.callToAction ? `CTA: ${panel.callToAction}` : "",
    panel.campaignObjective ? `Objective: ${panel.campaignObjective}` : "",
    panel.targetPlatform ? `Panel platform: ${panel.targetPlatform}` : "",
    panel.speakerFormat ? `Speaker format: ${panel.speakerFormat}` : "",
    panel.demoStepSummary ? `Demo steps: ${panel.demoStepSummary}` : "",
    panel.chapterOutline ? `Chapters: ${panel.chapterOutline}` : "",
    panel.customRequirements ? `Custom requirements: ${panel.customRequirements}` : "",
  ].filter(Boolean);

  const mediaSummary = (input.selectedMedia || [])
    .map((item) => `${item.role}:${item.assetId.slice(0, 8)}`)
    .join(", ") || "none";

  const brief = [
    `Production type: ${category.name}`,
    `Subtype focus: ${category.subtypes[0]}`,
    `User request: ${description}`,
    input.enhancedPrompt ? `Enhanced prompt draft: ${input.enhancedPrompt.slice(0, 500)}` : "",
    `Audience: ${input.audienceHint?.trim() || "General business / creator audience"}`,
    `Platform: ${panel.targetPlatform || platform}`,
    `Duration target: ${durationSeconds}s · Aspect: ${aspectRatio} · Style: ${visualStyle}`,
    `Characters/presenters: ${characters.join("; ")}`,
    ...panelNotes,
    packs.likenessConsent.granted ? "Likeness/voice consent: granted on project" : "",
    `Media kit: ${mediaSummary}`,
    `Export quality target: ${qualityRecommendation.recommendedLabel}`,
    ...qualityRecommendation.disclosure.slice(0, 2),
    `Quality bar: identifiable subjects, meaningful motion throughout, no static masquerade.`,
    `Engines: select only from capability matrix; conventional FFmpeg is never labeled AI.`,
  ].filter(Boolean).join("\n");

  const script = storyboard
    .map((scene) => `[${scene.title} — ~${scene.estimatedSeconds}s]\nNARRATION: ${scene.narration}\nVISUAL: ${scene.visualDirection}\nSUBJECT: ${scene.mainSubject}\nASSETS: ${scene.sourceAssetIds.join(", ") || "none"}\nPROMPT: ${scene.sceneSpecificPrompt}`)
    .join("\n\n");

  if (input.understanding && input.understanding.automatedVisionAvailable === false) {
    warnings.push(input.understanding.honesty);
  }
  if ((input.selectedMedia || []).length === 0) {
    warnings.push("No library assets selected — scenes have no sourceAssetIds yet. Select media before generation.");
  }

  return {
    productionType,
    productionTypeName: category.name,
    subtype: category.subtypes[0],
    purpose,
    targetAudience: input.audienceHint?.trim() || "General audience",
    distributionPlatform: panel.targetPlatform || platform,
    durationSeconds,
    aspectRatio,
    resolution: "HD",
    visualStyle,
    genre: category.name,
    narrativeStructure: `${storyboard.length}-beat ${category.name.toLowerCase()} structure`,
    sceneCount: storyboard.length,
    charactersAndPresenters: characters,
    voiceAndLanguage: language,
    audioRequirements: categoryAudioRequirements(productionType),
    musicRequirements: [/silent|no music/i.test(description) ? "No background music" : "Bed music under speech with ducking"],
    subtitlesAndCaptions:
      productionType === "social-creator" || productionType === "documentary-educational"
        ? "Burned-in captions recommended; localization tracked separately per locale matrix"
        : "Sidecar or burned-in captions as needed for accessibility",
    requiredSourceAssets,
    brandIdentityNotes: [
      "Preserve workspace brand colors, logo safe areas, and CTA wording when provided.",
      packs.brands.length ? `Brand packs: ${packs.brands.map((entry) => entry.name).join(", ")}` : "",
      panel.callToAction ? `CTA: ${panel.callToAction}` : "",
    ].filter(Boolean).join(" "),
    editingComplexity: durationSeconds > 180 || storyboard.length > 5 ? "complex" : durationSeconds > 45 ? "moderate" : "light",
    estimatedGenerationCostNote:
      "Estimate only after an approved GPU/provider host is selected. Planner never authorizes spend. A40 Wan TI2V-5B pilot is the preserved reference; no new GPU spend without fresh authorization.",
    appropriateEngines: engines,
    recommendedCreationMode,
    brief,
    script,
    storyboard,
    assetRequirements: [
      ...requiredSourceAssets.map((asset) => `Asset: ${asset}`),
      ...category.enginesHint.map((hint) => `Engine consideration: ${hint}`),
      modeMeta ? `Default creation mode: ${modeMeta.name}` : "Choose a creation mode",
      ...(input.selectedMedia || []).map((item) => `Selected ${item.role}: ${item.assetId}`),
    ],
    workflowSteps: [
      "Media Library → select assets",
      "Describe idea",
      "Analyze media (honest / manual)",
      "Improve prompt",
      ...workflowFor(productionType),
    ],
    qualityRecommendation,
    selectedMedia: input.selectedMedia || [],
    approvalRequiredBeforeSpend: true,
    honesty: {
      planIsEditable: true,
      expensiveJobsRequireExplicitApproval: true,
      unsupportedEnginesNotClaimedReady: true,
    },
    warnings,
  };
}

export function describeProductionPlannerCatalog() {
  return {
    categories: listVideoProductionCategories(),
    categoryCount: VIDEO_PRODUCTION_CATEGORIES.length,
    planner: "Deterministic natural-language planner with category-specific storyboard templates; editable brief/script/storyboard before spend.",
    productionEngine: describeProductionEngine(),
    categoryWorkflows: categoryWorkflowStatusSummary(),
  };
}

/** No-cost fixtures for auditing all nine categories. */
export const PRODUCTION_CATEGORY_FIXTURES: Array<{ categoryId: VideoProductionCategoryId; description: string }> = [
  { categoryId: "cinematic-movie", description: "A 90 second cinematic short film about a monsoon street at dusk with a slow push-in and emotional close." },
  { categoryId: "animation-cartoons", description: "A cheerful 2D cartoon explainer introducing a friendly robot character teaching recycling." },
  { categoryId: "podcasts-conversations", description: "Two-person podcast episode about startup funding with multi-camera style edits and highlight clips." },
  { categoryId: "interviews-presenters", description: "Executive message talking presenter for corporate training with clear key points and CTA." },
  { categoryId: "product-project-demos", description: "Software walkthrough tutorial showing three steps to create a project in our dashboard." },
  { categoryId: "marketing-advertising", description: "30 second Instagram Reels product launch ad with a clear CTA for wireless earbuds." },
  { categoryId: "documentary-educational", description: "Educational documentary lesson explaining how rain forms with simple scientific visuals." },
  { categoryId: "social-creator", description: "Vertical TikTok creator tip video with a fast hook, value beat, and subscribe CTA." },
  { categoryId: "custom-production", description: "Custom internal town-hall video mixing slides, talking points, and a closing thank-you." },
];
