import assert from "node:assert/strict";
import test from "node:test";
import {
  listActiveVideoProductionCategories,
  listVideoProductionCategories,
  VIDEO_PRODUCTION_CATEGORIES,
} from "../features/video-studio/production-categories";
import {
  planVideoProduction,
  PRODUCTION_CATEGORY_FIXTURES,
} from "../features/video-studio/production-planner";
import { buildVideoEngineCapabilityRegistry } from "../features/ai-video/capability-registry";

test("nine production categories are defined; eight active; animation deferred", () => {
  assert.equal(VIDEO_PRODUCTION_CATEGORIES.length, 9);
  assert.equal(listVideoProductionCategories().length, 9);
  assert.equal(listActiveVideoProductionCategories().length, 8);
  assert.equal(VIDEO_PRODUCTION_CATEGORIES.find((c) => c.id === "animation-cartoons")?.status, "deferred");
  assert.equal(PRODUCTION_CATEGORY_FIXTURES.length, 9);
});

test("each production category fixture yields distinct brief script storyboard", async () => {
  for (const fixture of PRODUCTION_CATEGORY_FIXTURES) {
    const plan = await planVideoProduction({
      description: fixture.description,
      preferredCategoryId: fixture.categoryId,
      language: "en-IN",
      audienceHint: "Test audience",
    });
    assert.equal(plan.productionType, fixture.categoryId, fixture.categoryId);
    assert.ok(plan.brief.includes(plan.productionTypeName), fixture.categoryId);
    assert.ok(plan.script.includes("NARRATION:"), fixture.categoryId);
    assert.ok(plan.storyboard.length >= 3, fixture.categoryId);
    assert.ok(plan.storyboard.every((scene) => scene.title && scene.narration && scene.visualDirection && scene.estimatedSeconds >= 3));
    assert.equal(plan.sceneCount, plan.storyboard.length);
    assert.ok(plan.workflowSteps.length >= 4);
    assert.equal(plan.approvalRequiredBeforeSpend, true);
    assert.ok(plan.charactersAndPresenters.length >= 1);
    assert.ok(plan.requiredSourceAssets.length >= 1);
    const seconds = plan.storyboard.reduce((sum, scene) => sum + scene.estimatedSeconds, 0);
    assert.equal(seconds, plan.durationSeconds);
  }
});

test("production planner builds editable brief/storyboard without spending", async () => {
  const plan = await planVideoProduction({
    description: "Create a 30 second Instagram Reels product launch ad with a clear CTA for a new wireless earbuds product.",
    language: "en-IN",
    audienceHint: "Young professionals",
  });
  assert.equal(plan.productionType, "marketing-advertising");
  assert.equal(plan.aspectRatio, "9:16");
  assert.ok(plan.storyboard.some((scene) => /hook|cta/i.test(scene.title)));
  assert.ok(plan.appropriateEngines.some((engine) => engine.id === "ffmpeg-conventional" && engine.available));
});

test("planner routes podcasts and presenters to matching categories", async () => {
  const podcast = await planVideoProduction({
    description: "Two-person podcast episode about startup funding with multi-camera style edits and highlight clips.",
  });
  assert.equal(podcast.productionType, "podcasts-conversations");
  assert.ok(podcast.warnings.some((item) => /ASR|transcription/i.test(item)));

  const presenter = await planVideoProduction({
    description: "Executive message talking presenter for corporate training with avatar option.",
    preferredCategoryId: "interviews-presenters",
  });
  assert.equal(presenter.productionType, "interviews-presenters");
  assert.ok(presenter.charactersAndPresenters.some((name) => /presenter/i.test(name)));
});

test("animation category warns Wan is not an animation engine claim", async () => {
  const plan = await planVideoProduction({
    description: "A cheerful 2D cartoon explainer with an original animated character.",
    preferredCategoryId: "animation-cartoons",
  });
  assert.equal(plan.visualStyle, "Animated");
  assert.ok(plan.warnings.some((item) => /animation/i.test(item)));
});

test("engine capability registry lists domains without claiming fake availability", async () => {
  const registry = await buildVideoEngineCapabilityRegistry({
    VIDEO_AI_PROVIDER_APPROVED: "false",
  });
  assert.ok(registry.engines.some((engine) => engine.domain === "text-to-video"));
  assert.ok(registry.engines.some((engine) => engine.domain === "asr"));
  assert.equal(registry.productionCategories.total, 9);
});

test("planner consumes reference packs and category panel settings", async () => {
  const plan = await planVideoProduction({
    description: "30s vertical product launch ad with CTA for Instagram Reels.",
    preferredCategoryId: "marketing-advertising",
    referencePacks: {
      characters: [],
      speakers: [],
      presenters: [],
      products: [{ id: "p1", name: "AeroBuds Pro", notes: "hero product", assetIds: [] }],
      brands: [{ id: "b1", name: "AeroAudio", notes: "", assetIds: [] }],
      likenessConsent: { granted: false, notes: "", grantedAt: null },
    },
    categoryPanelSettings: {
      campaignObjective: "Launch week",
      targetPlatform: "Instagram Reels",
      hookLine: "Hear everything",
      callToAction: "Shop now",
      chapterOutline: "",
      speakerFormat: "",
      demoStepSummary: "",
      customRequirements: "",
    },
  });
  assert.ok(plan.charactersAndPresenters.some((name) => /AeroBuds Pro/.test(name)));
  assert.ok(plan.brief.includes("Hook: Hear everything"));
  assert.ok(plan.brief.includes("CTA: Shop now"));
  assert.equal(plan.distributionPlatform, "Instagram Reels");
  assert.match(plan.brandIdentityNotes, /AeroAudio/);
});
