import assert from "node:assert/strict";
import test from "node:test";
import { validateVideoProject } from "../features/video-studio/service";
import { emptyReferencePacks, validateReferencePacks, validateCategoryPanelSettings } from "../features/video-studio/reference-packs";
import {
  assertGenerationJobAllowedForCategory,
  requireLikenessConsentForDomain,
} from "../features/video-studio/job-capability-routing";
import { listActiveVideoProductionCategories } from "../features/video-studio/production-categories";

function baseProject(overrides: Record<string, unknown> = {}) {
  return {
    creationMode: "text-to-video",
    title: "Stage 2 test",
    brief: "A short professional product walkthrough for the dashboard.",
    researchNotes: "",
    researchClaims: [],
    reelCollection: { sourceAssetId: "", reels: [] },
    durationSeconds: 30,
    purpose: "Training",
    videoType: "Product and project demonstrations",
    visualStyle: "Clean",
    audience: "Operators",
    industry: "Software",
    location: "",
    language: "English",
    aspectRatio: "16:9",
    exportResolution: "FULL_HD",
    script: "NARRATION: Hello",
    scenes: [{
      title: "Step 1",
      durationSeconds: 10,
      narration: "Open the app",
      visualDirection: "UI overview",
      presenterMode: "none",
      assetReference: "",
      voiceoverAssetReference: "",
      sourceAudioEnabled: false,
      sourceAudioVolume: 0.75,
      sourceStartSeconds: 0,
      sourceEndSeconds: null,
      shortClipPolicy: "loop",
      captionCues: [],
      transition: "cut",
    }],
    voiceoverSettings: {
      enabled: false, gender: "female", style: "Clear", language: "English",
      speed: 1, pitch: 0, volume: 1, pronunciation: [],
    },
    presenterSettings: {
      enabled: false,
      description: "",
      productionCategoryId: "product-project-demos",
      referencePacks: emptyReferencePacks(),
      categoryPanelSettings: {
        campaignObjective: "",
        targetPlatform: "",
        hookLine: "",
        callToAction: "",
        chapterOutline: "",
        speakerFormat: "",
        demoStepSummary: "1) Open 2) Create 3) Export",
        customRequirements: "",
      },
      productionKit: { selected: [], understanding: null, promptVersions: [], activePromptVersionId: null, qualityPreference: "BEST_AVAILABLE" },
    },
    subtitleSettings: { enabled: true, language: "English", style: "Clean" },
    musicSettings: { choice: "none", volume: 0.2 },
    brandingSettings: { enabled: false, brandName: "", primaryColor: "#4f46e5", logoReference: "" },
    ...overrides,
  };
}

test("eight active categories remain the professional completion set", () => {
  assert.equal(listActiveVideoProductionCategories().length, 8);
  assert.ok(!listActiveVideoProductionCategories().some((category) => category.id === "animation-cartoons"));
});

test("project validation persists category id, panel settings, and reference packs", () => {
  const packs = validateReferencePacks({
    characters: [{ id: "c1", name: "Hero", notes: "Lead", assetIds: [] }],
    speakers: [],
    presenters: [],
    products: [{ id: "p1", name: "Widget", notes: "", assetIds: [] }],
    brands: [],
    likenessConsent: { granted: false, notes: "", grantedAt: null },
  });
  const project = validateVideoProject(baseProject({
    presenterSettings: {
      enabled: false,
      description: "",
      productionCategoryId: "marketing-advertising",
      referencePacks: packs,
      categoryPanelSettings: {
        campaignObjective: "Launch",
        targetPlatform: "Instagram Reels",
        hookLine: "Stop scrolling",
        callToAction: "Shop now",
        chapterOutline: "",
        speakerFormat: "",
        demoStepSummary: "",
        customRequirements: "",
      },
      productionKit: { selected: [] },
    },
  }));
  assert.equal(project.presenterSettings.productionCategoryId, "marketing-advertising");
  assert.equal(project.presenterSettings.categoryPanelSettings?.hookLine, "Stop scrolling");
  assert.equal(project.presenterSettings.referencePacks?.products[0]?.name, "Widget");
  assert.equal(project.presenterSettings.referencePacks?.characters[0]?.name, "Hero");
});

test("category panel settings validation rejects non-objects", () => {
  assert.throws(() => validateCategoryPanelSettings([]), /Category panel settings must be an object/);
  const panel = validateCategoryPanelSettings({ hookLine: "  Go  ", callToAction: "Buy" });
  assert.equal(panel.hookLine, "Go");
  assert.equal(panel.callToAction, "Buy");
});

test("generation routing rejects deferred animation generative jobs", () => {
  const decision = assertGenerationJobAllowedForCategory({
    productionCategoryId: "animation-cartoons",
    mode: "TEXT_TO_VIDEO",
    prompt: "Animated robot explainer",
  });
  assert.equal(decision.allowed, false);
  assert.equal(decision.deferred, true);
});

test("generation routing rejects podcast text-to-video as category surface", () => {
  const decision = assertGenerationJobAllowedForCategory({
    productionCategoryId: "podcasts-conversations",
    mode: "TEXT_TO_VIDEO",
    prompt: "Generate a fake podcast video from text alone",
  });
  assert.equal(decision.allowed, false);
  assert.match(decision.reason, /not allowed|not part of/i);
});

test("generation routing allows podcast clip-to-video conventional path", () => {
  const decision = assertGenerationJobAllowedForCategory({
    productionCategoryId: "podcasts-conversations",
    mode: "CLIP_TO_VIDEO",
    prompt: "Assemble uploaded conversation clips",
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.domain, "ffmpeg-conventional");
});

test("generation routing allows marketing text-to-video (may wait for provider)", () => {
  const decision = assertGenerationJobAllowedForCategory({
    productionCategoryId: "marketing-advertising",
    mode: "TEXT_TO_VIDEO",
    prompt: "Product launch hook with clear CTA",
  });
  assert.equal(decision.allowed, true);
  assert.equal(decision.domain, "text-to-video");
});

test("custom production cannot bypass validation with browser automation claims", () => {
  const decision = assertGenerationJobAllowedForCategory({
    productionCategoryId: "custom-production",
    mode: "TEXT_TO_VIDEO",
    prompt: "ok custom short description here",
    claimedCapabilities: ["browser automation"],
  });
  assert.equal(decision.allowed, false);
  assert.match(decision.reason, /Browser automation/i);
});

test("avatar and lip-sync routes require likeness consent", () => {
  assert.equal(requireLikenessConsentForDomain("lip-sync", false).allowed, false);
  assert.equal(requireLikenessConsentForDomain("avatar", false).allowed, false);
  assert.equal(requireLikenessConsentForDomain("talking-head", true).allowed, true);
  assert.equal(requireLikenessConsentForDomain("text-to-video", false).allowed, true);
});
