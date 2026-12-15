import assert from "node:assert/strict";
import test from "node:test";
import { VIDEO_PRODUCTION_CATEGORIES } from "../features/video-studio/production-categories";
import {
  categoryWorkflowStatusSummary,
  getCategoryWorkflow,
  listCategoryWorkflows,
} from "../features/video-studio/category-workflows";
import {
  assertCategoryCoverage,
  describeProductionEngine,
  mapCategoryToModes,
  resolveCapabilityRoute,
  summarizeCategoryStatuses,
  validateCustomWorkflowRequirements,
} from "../features/video-studio/production-engine";
import { buildVideoEngineCapabilityRegistry } from "../features/ai-video/capability-registry";
import { describeProductionPlannerCatalog, planVideoProduction } from "../features/video-studio/production-planner";

test("production engine covers all nine categories with workflow specs", () => {
  const coverage = assertCategoryCoverage();
  assert.equal(coverage.ok, true, `missing: ${coverage.missing.join(",")}`);
  assert.equal(listCategoryWorkflows().length, 9);
  assert.equal(VIDEO_PRODUCTION_CATEGORIES.length, 9);
  for (const category of VIDEO_PRODUCTION_CATEGORIES) {
    const workflow = getCategoryWorkflow(category.id);
    assert.ok(workflow, category.id);
    assert.ok(workflow!.briefRequirements.length >= 3, category.id);
    assert.ok(workflow!.scriptStructure.length >= 3, category.id);
    assert.ok(workflow!.storyboardStructure.length >= 1, category.id);
    assert.ok(workflow!.sceneTypes.length >= 3, category.id);
    assert.ok(workflow!.acceptanceCriteria.length >= 2, category.id);
    assert.ok(workflow!.allowedModes.length >= 1, category.id);
    assert.ok(workflow!.requiredCapabilityDomains.includes("ffmpeg-conventional"), category.id);
  }
});

test("capability router refuses animation substitution and allows ffmpeg", () => {
  const caps = [
    { domain: "ffmpeg-conventional" as const, availability: "available" as const },
    { domain: "text-to-video" as const, availability: "available" as const },
    { domain: "animation" as const, availability: "not_configured" as const },
  ];
  const anim = resolveCapabilityRoute("animation-cartoons", "animation", caps);
  assert.equal(anim.allowed, false);
  assert.match(anim.reason, /dedicated capability|not available/i);

  const ffmpeg = resolveCapabilityRoute("animation-cartoons", "ffmpeg-conventional", caps);
  assert.equal(ffmpeg.allowed, true);

  const wanOk = resolveCapabilityRoute("marketing-advertising", "text-to-video", caps);
  assert.equal(wanOk.allowed, true);
});

test("custom workflow validation rejects unsupported claims", () => {
  const bad = validateCustomWorkflowRequirements({
    categoryId: "custom-production",
    description: "Custom short video",
    modeIds: ["not-a-real-mode"],
    claimedCapabilities: ["dedicated animation", "browser automation", "researched fact"],
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((error) => /Unsupported creation mode/i.test(error)));
  assert.ok(bad.errors.some((error) => /animation/i.test(error)));
  assert.ok(bad.errors.some((error) => /Browser automation/i.test(error)));
  assert.ok(bad.errors.some((error) => /researched fact/i.test(error)));

  const good = validateCustomWorkflowRequirements({
    categoryId: "social-creator",
    description: "Vertical tip video with a hook",
    modeIds: ["text-to-video", "clip-to-video"],
  });
  assert.equal(good.ok, true);
  assert.deepEqual(good.normalizedModeIds, ["text-to-video", "clip-to-video"]);
});

test("planner rejects descriptions that claim browser automation", async () => {
  await assert.rejects(
    () =>
      planVideoProduction({
        description: "Product demo using browser automation to record the whole dashboard walkthrough live.",
        preferredCategoryId: "product-project-demos",
      }),
    /Browser automation/i,
  );
});

test("category mode mapping and status summary stay honest", () => {
  const modes = mapCategoryToModes("podcasts-conversations");
  assert.ok(modes.includes("clip-to-video"));
  assert.ok(!modes.includes("text-to-video"));

  const summary = summarizeCategoryStatuses();
  assert.equal(summary.verified_working.length, 0);
  assert.equal(summary.quality_verified.length, 0);
  assert.equal(summary.deferred.length, 1);
  assert.ok(summary.deferred.includes("animation-cartoons"));
  assert.equal(summary.in_development.length, 8);

  const engine = describeProductionEngine();
  assert.equal(engine.architecture, "one-shared-engine-nine-workflows");
  assert.equal(engine.categories.length, 9);
  assert.equal(engine.activeCategories.length, 8);
  assert.deepEqual(engine.deferredCategories, ["animation-cartoons"]);

  const workflowSummary = categoryWorkflowStatusSummary();
  assert.equal(workflowSummary.total, 9);
  assert.equal(workflowSummary.activeCount, 8);
  assert.equal(workflowSummary.counts.deferred, 1);
  assert.equal(workflowSummary.counts.in_development, 8);
});

test("capability registry and planner catalog expose production engine", async () => {
  const registry = await buildVideoEngineCapabilityRegistry({});
  assert.ok(registry.productionEngine);
  assert.equal(registry.categoryWorkflows.total, 9);
  assert.match(registry.selectionPolicy, /Wan TI2V-5B is one adapter/i);

  const catalog = describeProductionPlannerCatalog();
  assert.equal(catalog.categoryCount, 9);
  assert.ok(catalog.productionEngine);
  assert.equal(catalog.categoryWorkflows.total, 9);
});
