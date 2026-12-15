/**
 * No-cost fixtures/mocks for Media Library → prompt enhance → planner integration.
 * These tests do not call GPUs, RunPod, or paid APIs.
 * They are NOT proof of genuine AI inference.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  inferDefaultRole,
  mediaKitAssetIds,
  validateProductionMediaKit,
} from "../features/video-studio/media-roles";
import { analyzeSelectedMedia } from "../features/video-studio/media-understanding";
import { buildStructuredPromptDraft, enhanceProductionPrompt } from "../features/video-studio/prompt-enhancement";
import { planVideoProduction } from "../features/video-studio/production-planner";
import {
  dimensionsForAspect,
  recommendProductionQuality,
  validateExportDimensions,
} from "../features/video-studio/quality-recommendations";
import { fitSceneDurationsToTarget } from "../features/video-studio/scenes";
import { validateVideoProject, type VideoScene } from "../features/video-studio/service";

const FIXTURE_ASSETS = [
  { id: "11111111-1111-4111-8111-111111111111", originalName: "product-hero.png", mimeType: "image/png", sizeBytes: 12000, description: "earbuds product", tags: ["product"] },
  { id: "22222222-2222-4222-8222-222222222222", originalName: "logo.png", mimeType: "image/png", sizeBytes: 4000, tags: ["logo"] },
  { id: "33333333-3333-4333-8333-333333333333", originalName: "demo-clip.mp4", mimeType: "video/mp4", sizeBytes: 90000 },
  { id: "44444444-4444-4444-8444-444444444444", originalName: "voice.wav", mimeType: "audio/wav", sizeBytes: 20000 },
];

test("infers media roles and validates multi-selection ownership shape", () => {
  assert.equal(inferDefaultRole("image/png", "brand-logo.png"), "logo");
  assert.equal(inferDefaultRole("image/jpeg", "product-packshot.jpg"), "product-photo");
  assert.equal(inferDefaultRole("video/mp4", "source.mp4"), "source-video");
  assert.equal(inferDefaultRole("audio/mpeg", "music-bed.mp3"), "music-audio");
  const kit = validateProductionMediaKit({
    selected: [
      { assetId: FIXTURE_ASSETS[0].id, role: "product-photo", sceneIndexes: [0, 2] },
      { assetId: FIXTURE_ASSETS[1].id, role: "logo", sceneIndexes: [3] },
    ],
    qualityPreference: "FULL_HD",
  });
  assert.equal(kit.selected.length, 2);
  assert.deepEqual(mediaKitAssetIds(kit).sort(), [FIXTURE_ASSETS[0].id, FIXTURE_ASSETS[1].id].sort());
  assert.throws(() => validateProductionMediaKit({
    selected: [
      { assetId: FIXTURE_ASSETS[0].id, role: "product-photo" },
      { assetId: FIXTURE_ASSETS[0].id, role: "logo" },
    ],
  }), /once/i);
});

test("media understanding is honest metadata/manual only (fixture)", () => {
  const understanding = analyzeSelectedMedia({
    selected: [
      { assetId: FIXTURE_ASSETS[0].id, role: "product-photo", manualDescription: "Black wireless earbuds on marble" },
      { assetId: FIXTURE_ASSETS[3].id, role: "voice-audio" },
    ],
    assets: FIXTURE_ASSETS,
  });
  assert.equal(understanding.automatedVisionAvailable, false);
  assert.match(understanding.honesty, /No automated vision/i);
  assert.equal(understanding.items.length, 2);
  assert.ok(understanding.items[0].mainSubjects.some((value) => /earbuds|Product|Black/i.test(value)));
  assert.equal(understanding.items[0].videoDurationSeconds, null);
});

test("structured prompt draft is labeled not AI-generated (fixture)", async () => {
  const understanding = analyzeSelectedMedia({
    selected: [{ assetId: FIXTURE_ASSETS[0].id, role: "product-photo", manualDescription: "earbuds" }],
    assets: FIXTURE_ASSETS,
  });
  const result = await enhanceProductionPrompt({
    originalPrompt: "Launch ad for wireless earbuds on Instagram Reels",
    selected: [{ assetId: FIXTURE_ASSETS[0].id, role: "product-photo" }],
    understanding,
    productionCategoryId: "marketing-advertising",
    creationMode: "image-to-video",
    visualStyle: "Clean product",
    targetAudience: "Young professionals",
    durationSeconds: 30,
    aspectRatio: "9:16",
    sceneCount: 4,
    preferLocalTextProvider: false,
    modelCapabilities: {
      providerId: "owned-wan-worker",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      maxDurationSeconds: 5,
      resolutions: ["HD"],
      supportsNegativePrompt: true,
    },
  });
  assert.equal(result.usedAiTextProvider, false);
  assert.equal(result.version.enhancementSource, "structured-template");
  assert.match(result.version.honestyNotice, /not AI-generated/i);
  assert.ok(result.version.improvedProfessional.includes("earbuds") || result.version.subjectConsistency.toLowerCase().includes("earbud"));
  assert.ok(result.version.cinematic.length > 20);
  assert.ok(result.version.maximumQuality.length > 20);
  assert.ok(result.version.negativePrompt.length > 10);
  assert.equal(result.version.scenePrompts.length, 4);
});

test("preferring local text provider without Ollama keeps structured template (fixture)", async () => {
  const result = await enhanceProductionPrompt({
    originalPrompt: "Short creator teaser for a new gadget",
    selected: [],
    preferLocalTextProvider: true,
    environment: { AI_TEXT_PROVIDER: "", NODE_ENV: "test" },
  });
  assert.equal(result.usedAiTextProvider, false);
  assert.equal(result.version.enhancementSource, "structured-template");
  assert.match(result.version.honestyNotice, /unavailable|structured|not AI/i);
});

test("planner assigns selected media to scenes with generation status", async () => {
  const selected = [
    { assetId: FIXTURE_ASSETS[0].id, role: "product-photo" as const, sceneIndexes: [0] },
    { assetId: FIXTURE_ASSETS[1].id, role: "logo" as const, sceneIndexes: [3] },
  ];
  const understanding = analyzeSelectedMedia({ selected, assets: FIXTURE_ASSETS });
  const plan = await planVideoProduction({
    description: "30 second Instagram Reels product launch ad with CTA for wireless earbuds",
    preferredCategoryId: "marketing-advertising",
    selectedMedia: selected,
    understanding,
    enhancedPrompt: "Professional vertical ad featuring black wireless earbuds",
    qualityPreference: "UHD_4K",
    aspectRatio: "9:16",
  });
  assert.equal(plan.aspectRatio, "9:16");
  assert.ok(plan.storyboard[0].sourceAssetIds.includes(FIXTURE_ASSETS[0].id));
  assert.ok(plan.storyboard.every((scene) => scene.sceneSpecificPrompt && scene.cameraMovement && scene.compatibleEngine && scene.generationStatus && scene.lightingComposition));
  assert.ok(plan.qualityRecommendation);
  assert.equal(plan.qualityRecommendation?.exportResolution, "4K");
  assert.ok(plan.qualityRecommendation?.disclosure.some((line) => /Native AI|Upscale|Final export/i.test(line)));
  assert.ok(plan.qualityRecommendation?.intermediateProcessing.width > 0);
  assert.ok(plan.qualityRecommendation?.finalExport.height > 0);
});

test("quality recommendations distinguish native vs intermediate vs upscale vs export", () => {
  const rec = recommendProductionQuality({
    preference: "UHD_4K",
    aspectRatio: "9:16",
    environment: {
      VIDEO_AI_PROVIDER: "owned",
      OWNED_INFERENCE_WORKER_URL: "http://127.0.0.1:9",
      OWNED_INFERENCE_WORKER_TOKEN: "test-token-with-24-chars-min",
      VIDEO_AI_PROVIDER_APPROVED: "false",
    },
  });
  assert.equal(rec.exportPixelSize.width, 2160);
  assert.equal(rec.exportPixelSize.height, 3840);
  assert.equal(rec.nativeGeneration.known, true);
  assert.equal(rec.upscale.required, true);
  assert.equal(rec.finalExport.width, 2160);
  assert.ok(rec.disclosure.some((line) => /not claim native 4K|Upscale|Final export/i.test(line)));
  const square = dimensionsForAspect(1920, 1080, "1:1");
  assert.equal(square.width, square.height);
  assert.equal(validateExportDimensions({ width: 1280, height: 720 }, { width: 1280, height: 720 }), true);
});

test("prompt versions retain original and enhanced fields for restore/compare (fixture)", () => {
  const v1 = buildStructuredPromptDraft({
    originalPrompt: "First draft product teaser",
    selected: [{ assetId: FIXTURE_ASSETS[0].id, role: "product-photo" }],
    productionCategoryId: "social-creator",
    durationSeconds: 15,
    aspectRatio: "9:16",
    sceneCount: 3,
  });
  const v2 = buildStructuredPromptDraft({
    originalPrompt: "Second draft product teaser with stronger CTA",
    selected: [{ assetId: FIXTURE_ASSETS[0].id, role: "product-photo" }],
    productionCategoryId: "social-creator",
    durationSeconds: 15,
    aspectRatio: "9:16",
    sceneCount: 3,
  });
  assert.notEqual(v1.id, v2.id);
  assert.equal(v1.enhancementSource, "structured-template");
  assert.ok(v1.originalPrompt.includes("First draft"));
  const kit = validateProductionMediaKit({
    selected: [{ assetId: FIXTURE_ASSETS[0].id, role: "product-photo" }],
    promptVersions: [v1, v2],
    activePromptVersionId: v1.id,
  });
  assert.equal(kit.activePromptVersionId, v1.id);
  assert.equal(kit.promptVersions?.length, 2);
});

test("media understanding rejects assets missing from the workspace library fixture (tenant isolation shape)", () => {
  assert.throws(() => analyzeSelectedMedia({
    selected: [{ assetId: "99999999-9999-4999-8999-999999999999", role: "primary-image" }],
    assets: FIXTURE_ASSETS,
  }), /not available in this workspace library/i);
  assert.throws(() => validateProductionMediaKit({
    selected: [{ assetId: "not-a-uuid", role: "logo" }],
  }), /workspace library asset/i);
});

test("media preview metadata and scene assignment persist in kit fixture", () => {
  const videoMeta = FIXTURE_ASSETS[2];
  assert.equal(videoMeta.mimeType, "video/mp4");
  assert.ok(videoMeta.sizeBytes > 0);
  const kit = validateProductionMediaKit({
    selected: [
      { assetId: FIXTURE_ASSETS[0].id, role: "product-photo", sceneIndexes: [0, 1], manualDescription: "hero packshot" },
      { assetId: FIXTURE_ASSETS[2].id, role: "source-video", sceneIndexes: [1] },
    ],
  });
  assert.deepEqual(kit.selected[0].sceneIndexes, [0, 1]);
  assert.equal(kit.selected[0].manualDescription, "hero packshot");
  assert.deepEqual(kit.selected[1].sceneIndexes, [1]);
});

test("model capability matching omits negative prompts when unsupported and notes engine limits", () => {
  const withNeg = buildStructuredPromptDraft({
    originalPrompt: "Capability-aware product clip for store launch",
    selected: [{ assetId: FIXTURE_ASSETS[0].id, role: "product-photo" }],
    modelCapabilities: {
      providerId: "owned-wan-worker",
      modes: ["TEXT_TO_VIDEO"],
      maxDurationSeconds: 5,
      resolutions: ["HD"],
      supportsNegativePrompt: true,
    },
  });
  assert.ok(withNeg.negativePrompt.length > 0);
  assert.match(withNeg.improvedProfessional, /owned-wan-worker|max 5s/i);
  const noNeg = buildStructuredPromptDraft({
    originalPrompt: "Capability-aware product clip for store launch",
    selected: [{ assetId: FIXTURE_ASSETS[0].id, role: "product-photo" }],
    modelCapabilities: { supportsNegativePrompt: false },
  });
  assert.equal(noNeg.negativePrompt, "");
});

test("resolution validation fails when actual metadata does not match expected export size", () => {
  assert.equal(validateExportDimensions({ width: 1920, height: 1080 }, { width: 1920, height: 1080 }), true);
  assert.equal(validateExportDimensions({ width: 1280, height: 720 }, { width: 1920, height: 1080 }), false);
  const wide = dimensionsForAspect(1920, 1080, "16:9");
  assert.equal(wide.width, 1920);
  assert.equal(wide.height, 1080);
  const vertical = dimensionsForAspect(1920, 1080, "9:16");
  assert.equal(vertical.width, 1080);
  assert.equal(vertical.height, 1920);
});

test("fitSceneDurationsToTarget makes scene sum equal project duration (fixture)", () => {
  const scenes = [
    { durationSeconds: 10 },
    { durationSeconds: 20 },
    { durationSeconds: 5 },
  ] as VideoScene[];
  const fitted = fitSceneDurationsToTarget(scenes, 30);
  assert.equal(fitted.reduce((sum, scene) => sum + scene.durationSeconds, 0), 30);
  assert.ok(fitted.every((scene) => scene.durationSeconds >= 1));
});

test("project validation persists production kit asset refs and scene generation fields", () => {
  const project = validateVideoProject({
    creationMode: "text-to-video",
    title: "Media kit project",
    brief: "A brief for media kit persistence testing with enough characters.",
    researchNotes: "",
    researchClaims: [],
    reelCollection: { sourceAssetId: "", reels: [] },
    durationSeconds: 20,
    purpose: "Brand awareness",
    videoType: "Marketing and advertising",
    visualStyle: "Energetic",
    audience: "General audience",
    industry: "General Business",
    location: "",
    language: "English",
    aspectRatio: "9:16",
    exportResolution: "HD",
    script: "Script",
    scenes: [
      {
        title: "Hook",
        durationSeconds: 10,
        narration: "Hi",
        visualDirection: "Product",
        presenterMode: "none",
        assetReference: FIXTURE_ASSETS[0].id,
        voiceoverAssetReference: "",
        sourceAudioEnabled: false,
        sourceAudioVolume: 0.75,
        sourceStartSeconds: 0,
        sourceEndSeconds: null,
        shortClipPolicy: "loop",
        captionCues: [],
        transition: "cut",
        generationPrompt: "Hero product motion",
        cameraInstructions: "slow-push-in",
        lightingComposition: "soft key",
        compatibleEngine: "ffmpeg-conventional",
        generationStatus: "conventional_only",
      },
      {
        title: "CTA",
        durationSeconds: 10,
        narration: "Buy",
        visualDirection: "Logo",
        presenterMode: "none",
        assetReference: "",
        voiceoverAssetReference: "",
        sourceAudioEnabled: false,
        sourceAudioVolume: 0.75,
        sourceStartSeconds: 0,
        sourceEndSeconds: null,
        shortClipPolicy: "loop",
        captionCues: [],
        transition: "fade",
      },
    ],
    voiceoverSettings: { enabled: false, gender: "female", style: "Clear", language: "English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
    presenterSettings: {
      enabled: false,
      description: "",
      productionKit: {
        selected: [
          { assetId: FIXTURE_ASSETS[0].id, role: "product-photo", sceneIndexes: [0] },
          { assetId: FIXTURE_ASSETS[1].id, role: "logo", sceneIndexes: [1] },
        ],
        promptVersions: [],
        activePromptVersionId: null,
        qualityPreference: "HD",
      },
    },
    subtitleSettings: { enabled: true, language: "English", style: "Clean" },
    musicSettings: { choice: "none", volume: 0.2 },
    brandingSettings: { enabled: false, brandName: "", primaryColor: "#4f46e5", logoReference: "" },
  });
  assert.equal(project.presenterSettings.productionKit?.selected.length, 2);
  assert.equal(project.scenes[0].assetReference, FIXTURE_ASSETS[0].id);
  assert.equal(project.scenes[0].generationStatus, "conventional_only");
  assert.equal(project.scenes[0].generationPrompt, "Hero product motion");
  assert.equal(project.scenes[1].generationStatus, "not_requested");
});
