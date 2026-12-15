import { createGcpGpuAdapter } from "./adapters/gcp";
import { createRunpodGpuAdapter } from "./adapters/runpod";
import type { GpuInfrastructureAdapter, GpuProviderId } from "./types";

export type GpuPlanEnvMap = NodeJS.ProcessEnv | Record<string, string | undefined>;

export function discoverGpuInfrastructureAdapter(
  environment: GpuPlanEnvMap = process.env,
): GpuInfrastructureAdapter {
  const kind = (environment.GPU_INFRA_PROVIDER?.trim() || "runpod").toLowerCase() as GpuProviderId | string;
  if (kind === "gcp") return createGcpGpuAdapter();
  return createRunpodGpuAdapter(environment);
}

export function describeGpuInfrastructurePlan(environment: GpuPlanEnvMap = process.env) {
  const adapter = discoverGpuInfrastructureAdapter(environment);
  const primarySku = "runpod-l40-48g";
  const fallbackSku = "runpod-a40-48g";
  const blockedSku = "runpod-rtx-a5000-24g";
  const proposedBudgetUsd = Number(environment.GPU_EXPERIMENT_PROPOSED_BUDGET_USD ?? 25);
  const proposedPilotCapUsd = Number(environment.GPU_EXPERIMENT_PROPOSED_PILOT_CAP_USD ?? 8);
  return {
    customerExperience: "Browser-only. Customers never install GPUs, Python, or models.",
    developmentProvider: "runpod",
    productionProviderPlanned: "gcp",
    primarySku,
    fallbackSku,
    blockedSku,
    recommendedSkuRationale:
      "L40: 48 GB VRAM + 94 GB RAM clears Wan TI2V offload host-RAM floor; fits $8 pilot; CUDA 12.1 compatible. A5000 blocked (25 GB RAM).",
    proposedMaxBudgetUsd: Number.isFinite(proposedBudgetUsd) ? proposedBudgetUsd : 25,
    proposedPilotHardCapUsd: Number.isFinite(proposedPilotCapUsd) ? proposedPilotCapUsd : 8,
    spendingApproved: environment.GPU_SPENDING_APPROVED === "true",
    weightDownloadApproved: environment.MODEL_WEIGHT_DOWNLOAD_APPROVED === "true",
    primaryEstimate: adapter.estimateCosts(primarySku, Number.isFinite(proposedBudgetUsd) ? proposedBudgetUsd : 25),
    fallbackEstimate: adapter.estimateCosts(fallbackSku, Number.isFinite(proposedBudgetUsd) ? proposedBudgetUsd : 25),
    skus: adapter.listSkus(),
    comparisonDoc: "infra/gpu/wan22-ti2v-a5000/GPU_SKU_COMPARISON.md",
    firstExperiment: {
      modelId: "wan-2.2-ti2v-5b",
      modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
      mustUseOwnedWeights: true,
      forbidHostedWanApis: true,
      forbidRunpodPublicGenerationEndpoints: true,
      packagePath: "infra/gpu/wan22-ti2v-a5000",
    },
    rules: [
      "No GPU rental, weight downloads, or cloud spend without explicit operator action after preflight PASS.",
      "Chat-authorized ≤$8 Secure L40 Wan pilot: enforce cumulative hard cap (GPU + storage + downloads + associated charges).",
      "RUNPOD_API_KEY only from process env or uncommitted .env.local — never log, commit, or ship to the browser.",
      "Run gpu:l40-preflight (auth, credit, L40 Secure availability, projected cost) before any Pod create; abort on failure.",
      "Resume via gpu:l40-resume without changing model, scope, or budget; AI T2V/I2V stay blocked until genuine validated MP4s.",
      "Do not auto-retry paid inference, recreate instances, or leave idle GPUs running.",
      "GPU-provider ops stay behind infra adapters; app must remain portable to GCP.",
      "Do not rent Secure A5000 for official Wan TI2V offload.",
    ],
  };
}
