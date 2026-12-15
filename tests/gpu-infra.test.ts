import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { createRunpodGpuAdapter } from "../infra/gpu/adapters/runpod";
import { createGcpGpuAdapter } from "../infra/gpu/adapters/gcp";
import { describeGpuInfrastructurePlan, discoverGpuInfrastructureAdapter } from "../infra/gpu/registry";
import { createOwnedInferenceWorkerClient, resolveOwnedInferenceWorkerStatus } from "../infra/gpu/owned-inference-worker";
import { discoverVideoGenerationProvider } from "../features/ai-video/provider-registry";
import { createOwnedWanWorkerProvider } from "../features/ai-video/adapters/owned-wan-worker";

test("RunPod adapter refuses provisioning without spending approval and without live API calls", async () => {
  const adapter = createRunpodGpuAdapter({ RUNPOD_API_KEY: "" });
  const estimate = adapter.estimateCosts("runpod-l40-48g", 8);
  assert.equal(estimate.hourlyUsd, 0.82);
  assert.equal(estimate.proposedMaxBudgetUsd, 8);
  assert.match(estimate.notes.join(" "), /auto-provision remains refused|hard cap is \$8/i);

  const refused = await adapter.createInstance({
    skuId: "runpod-l40-48g",
    spendingApproved: false,
    proposedBudgetUsd: 8,
  });
  assert.equal(refused.status, "refused");
  assert.match(refused.message, /No RunPod pod was created/i);
});

test("RunPod adapter still refuses automatic creation even if spendingApproved flag is true", async () => {
  const adapter = createRunpodGpuAdapter({ RUNPOD_API_KEY: "test-key" });
  const result = await adapter.createInstance({
    skuId: "runpod-l40-48g",
    spendingApproved: true,
  });
  assert.equal(result.status, "refused");
  assert.match(result.message, /operator runbook|automatic Pod creation remains disabled/i);
});

test("A5000 SKU is explicitly refused as host-RAM blocked", async () => {
  const adapter = createRunpodGpuAdapter({ RUNPOD_API_KEY: "test-key" });
  const result = await adapter.createInstance({
    skuId: "runpod-rtx-a5000-24g",
    spendingApproved: true,
  });
  assert.equal(result.status, "refused");
  assert.match(result.message, /blocked/i);
});

test("GPU plan defaults to RunPod L40 with A40 secondary and GCP production", () => {
  const plan = describeGpuInfrastructurePlan({ GPU_EXPERIMENT_PROPOSED_BUDGET_USD: "25", GPU_EXPERIMENT_PROPOSED_PILOT_CAP_USD: "8" });
  assert.equal(plan.developmentProvider, "runpod");
  assert.equal(plan.productionProviderPlanned, "gcp");
  assert.equal(plan.primarySku, "runpod-l40-48g");
  assert.equal(plan.fallbackSku, "runpod-a40-48g");
  assert.equal(plan.blockedSku, "runpod-rtx-a5000-24g");
  assert.equal(plan.firstExperiment.modelId, "wan-2.2-ti2v-5b");
  assert.equal(plan.spendingApproved, false);
  assert.equal(plan.proposedPilotHardCapUsd, 8);
  assert.equal(plan.primaryEstimate.hourlyUsd, 0.82);
  assert.equal(discoverGpuInfrastructureAdapter().providerId, "runpod");
  assert.equal(createGcpGpuAdapter().providerId, "gcp");
});

test("owned inference worker client requires server token and approval; never calls without gates", async () => {
  assert.equal(createOwnedInferenceWorkerClient({}), null);
  const status = resolveOwnedInferenceWorkerStatus({});
  assert.equal(status.configured, false);

  assert.throws(
    () => createOwnedInferenceWorkerClient({ OWNED_INFERENCE_WORKER_URL: "http://127.0.0.1:9" }),
    /OWNED_INFERENCE_WORKER_TOKEN/,
  );

  let called = false;
  const client = createOwnedInferenceWorkerClient(
    {
      OWNED_INFERENCE_WORKER_URL: "http://127.0.0.1:9",
      OWNED_INFERENCE_WORKER_TOKEN: "test-token-with-24-chars-min",
      VIDEO_AI_PROVIDER_APPROVED: "false",
      GPU_SPENDING_APPROVED: "false",
    },
    async () => {
      called = true;
      return new Response("{}");
    },
  );
  assert.ok(client);
  await assert.rejects(
    () => client!.submit({
      mode: "TEXT_TO_VIDEO",
      prompt: "test",
      durationSeconds: 2,
      aspectRatio: "16:9",
      resolution: "HD",
      idempotencyKey: "idem-test-001",
      ownerId: "org-test",
    }),
    /APPROVED|No request was sent/i,
  );
  assert.equal(called, false);

  await assert.rejects(
    () => client!.submit({
      mode: "TEXT_TO_VIDEO",
      prompt: "test",
      durationSeconds: 2,
      aspectRatio: "16:9",
      resolution: "HD",
      idempotencyKey: "idem-test-002",
    }),
    /ownerId/,
  );
});

test("owned Wan worker adapter is discoverable and refuses submit without approval/owner", async () => {
  assert.equal(createOwnedWanWorkerProvider({}), null);
  const provider = createOwnedWanWorkerProvider({
    OWNED_INFERENCE_WORKER_URL: "http://127.0.0.1:9",
    OWNED_INFERENCE_WORKER_TOKEN: "test-token-with-24-chars-min",
    VIDEO_AI_PROVIDER_APPROVED: "false",
  });
  assert.ok(provider);
  assert.equal(provider!.id, "owned-wan-worker");
  assert.deepEqual(provider!.capabilities.modes, ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"]);
  assert.equal(provider!.capabilities.maxDurationSeconds, 5);
  await assert.rejects(
    () => provider!.submit({
      mode: "TEXT_TO_VIDEO",
      prompt: "test",
      durationSeconds: 2,
      aspectRatio: "9:16",
      resolution: "HD",
      language: "en",
      sourceAssetIds: [],
      idempotencyKey: "idem-owned-001",
      ownerId: "org-1",
    }),
    /APPROVED|No request was sent/i,
  );
  await assert.rejects(
    () => provider!.getJob("wan22-missing"),
    /ownerId|Unknown owned-worker/i,
  );

  const discovered = discoverVideoGenerationProvider({
    VIDEO_AI_PROVIDER: "owned",
    OWNED_INFERENCE_WORKER_URL: "http://127.0.0.1:9",
    OWNED_INFERENCE_WORKER_TOKEN: "test-token-with-24-chars-min",
  });
  assert.equal(discovered?.id, "owned-wan-worker");
});

test("Wan package includes GPU comparison, CI Dockerfile, and L40 cost plan", () => {
  const root = join(process.cwd(), "infra", "gpu", "wan22-ti2v-a5000");
  for (const relative of [
    "README.md",
    "Dockerfile",
    "Dockerfile.ci",
    "DOCKER_CI_VALIDATION.md",
    "GPU_SKU_COMPARISON.md",
    "HOST_RAM_ANALYSIS.md",
    "COST_ESTIMATE.json",
    "worker/app.py",
    "scripts/acceptance-checklist.md",
    "scripts/validate-ci-image.mjs",
  ]) {
    assert.equal(existsSync(join(root, relative)), true, relative);
  }
  assert.equal(existsSync(join(process.cwd(), ".github", "workflows", "wan22-worker-ci.yml")), true);

  const cost = JSON.parse(readFileSync(join(root, "COST_ESTIMATE.json"), "utf8")) as {
    spendingPermission: boolean;
    spendingApprovalRequested?: boolean;
    proposedPilotHardCapUsd: number;
    recommendedSku: { id: string; hourlyUsdReference: number };
  };
  assert.equal(cost.spendingPermission, false);
  assert.equal(cost.spendingApprovalRequested, false);
  assert.equal(cost.proposedPilotHardCapUsd, 8);
  assert.equal(cost.recommendedSku.id, "runpod-l40-48g");
  assert.equal(cost.recommendedSku.hourlyUsdReference, 0.82);

  const comparison = readFileSync(join(root, "GPU_SKU_COMPARISON.md"), "utf8");
  assert.match(comparison, /L40/);
  assert.match(comparison, /Recommended/);
  assert.match(comparison, /GB200/);
  assert.match(comparison, /not requested/i);
});
