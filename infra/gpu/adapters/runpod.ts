import type { GpuCostEstimate, GpuInfrastructureAdapter, GpuInstanceHandle, GpuInstanceRequest, GpuSku } from "../types";
import { assertNotBrowserBundle, loadSecureOperatorEnv, type GpuEnvMap } from "../secure-env";
import { L40_PILOT_HARD_CAP_USD, L40_SKU_ID } from "../l40-pilot-preflight";

const SKUS: GpuSku[] = [
  {
    id: "runpod-l40-48g",
    label: "NVIDIA L40 48 GB VRAM / 94 GB RAM (RunPod Secure Cloud)",
    vramGb: 48,
    providerNativeRef: "NVIDIA L40",
    notes:
      "Recommended first Wan 2.2 TI2V pilot SKU after A5000 host-RAM block. Reference ~$0.82/hr Secure — re-verify before approval. See GPU_SKU_COMPARISON.md.",
  },
  {
    id: "runpod-a40-48g",
    label: "NVIDIA A40 48 GB VRAM / 50 GB RAM (RunPod Secure Cloud)",
    vramGb: 48,
    providerNativeRef: "NVIDIA A40",
    notes: "Cheaper 48 GB option; 50 GB host RAM is marginal vs ≥48 GB practical floor. Secondary if L40 unavailable.",
  },
  {
    id: "runpod-rtx-a6000-48g",
    label: "NVIDIA RTX A6000 48 GB VRAM / 50 GB RAM (RunPod Secure Cloud)",
    vramGb: 48,
    providerNativeRef: "NVIDIA RTX A6000",
    notes: "Same RAM profile as A40 at higher hourly — not preferred over L40 or A40.",
  },
  {
    id: "runpod-rtx-4090-24g",
    label: "NVIDIA RTX 4090 24 GB VRAM / 41 GB RAM (RunPod Secure Cloud)",
    vramGb: 24,
    providerNativeRef: "NVIDIA GeForce RTX 4090",
    notes: "Not recommended for first pilot: 41 GB RAM below practical floor; VRAM at ~24 GB peak edge.",
  },
  {
    id: "runpod-rtx-a5000-24g",
    label: "NVIDIA RTX A5000 24 GB VRAM / 25 GB RAM (RunPod Secure Cloud) — BLOCKED",
    vramGb: 24,
    providerNativeRef: "NVIDIA RTX A5000",
    notes: "BLOCKED for official Wan offload: 25 GB host RAM < ~29 GiB T5+DiT CPU residency.",
  },
];

const HOURLY: Record<string, number> = {
  "runpod-l40-48g": 0.82,
  "runpod-a40-48g": 0.59,
  "runpod-rtx-a6000-48g": 0.69,
  "runpod-rtx-4090-24g": 0.89,
  "runpod-rtx-a5000-24g": 0.27,
};

/**
 * RunPod Secure Cloud adapter.
 * Isolates provider-specific operations. Never used for RunPod public generation endpoints.
 * Does not create pods, download weights, or call RunPod APIs until spendingApproved.
 * API key is read only from process env / uncommitted .env.local via secure-env (never logged).
 */
export type { GpuEnvMap };

export function createRunpodGpuAdapter(environment: GpuEnvMap = process.env): GpuInfrastructureAdapter {
  assertNotBrowserBundle();
  const secureEnv = loadSecureOperatorEnv({ environment });
  const apiKey = secureEnv.RUNPOD_API_KEY?.trim() || "";

  function refuse(skuId: string, reason: string): GpuInstanceHandle {
    return {
      providerId: "runpod",
      instanceId: "refused",
      skuId,
      status: "refused",
      publicWorkerUrl: null,
      hourlyUsdEstimate: HOURLY[skuId] ?? null,
      message: reason,
    };
  }

  return {
    providerId: "runpod",
    listSkus() {
      return SKUS;
    },
    estimateCosts(skuId, proposedBudgetUsd) {
      const hourly = HOURLY[skuId] ?? 0.82;
      const estimate: GpuCostEstimate = {
        providerId: "runpod",
        skuId,
        hourlyUsd: hourly,
        weightDownloadGbEstimate: 32,
        storageGbEstimate: 80,
        networkingGbEstimate: 0,
        proposedMaxBudgetUsd: proposedBudgetUsd,
        estimatedHoursAtBudget: hourly > 0 ? Number((proposedBudgetUsd / hourly).toFixed(1)) : 0,
        notes: [
          "Prices are planning estimates from runpod.io/pricing; confirm Secure Cloud list price + listed system RAM before approval.",
          "Recommended first pilot SKU is runpod-l40-48g. A5000 is blocked (host RAM).",
          "Network volume ~$0.07/GB/mo; ingress/egress $0 per Runpod Pod docs — download still burns GPU time.",
          `Authorized chat pilot hard cap is $${L40_PILOT_HARD_CAP_USD} cumulative (GPU + storage + downloads + associated charges). App auto-provision remains refused.`,
          "Do not leave idle pods running. Destroy after acceptance tests.",
          "Use our owned Wan worker image — never RunPod public video-generation endpoints.",
          "Run npm run gpu:l40-preflight before any rental; abort on auth/credit/L40/cost failures.",
        ],
        spendingApprovedRequired: true,
      };
      return estimate;
    },
    async createInstance(request: GpuInstanceRequest) {
      if (!SKUS.some((sku) => sku.id === request.skuId)) {
        return refuse(request.skuId, `Unknown RunPod SKU "${request.skuId}".`);
      }
      if (request.skuId === "runpod-rtx-a5000-24g") {
        return refuse(
          request.skuId,
          "RTX A5000 Secure (25 GB RAM) is blocked for Wan 2.2 TI2V official offload. Choose L40 (recommended) or another ≥48 GB RAM host. No pod was created.",
        );
      }
      if (request.skuId !== L40_SKU_ID) {
        return refuse(
          request.skuId,
          `Only ${L40_SKU_ID} is allowed for the ≤$${L40_PILOT_HARD_CAP_USD} Wan pilot. No pod was created.`,
        );
      }
      const proposed = request.proposedBudgetUsd ?? L40_PILOT_HARD_CAP_USD;
      if (proposed > L40_PILOT_HARD_CAP_USD) {
        return refuse(
          request.skuId,
          `Proposed budget $${proposed} exceeds the $${L40_PILOT_HARD_CAP_USD} cumulative hard cap. No pod was created.`,
        );
      }
      if (!request.spendingApproved) {
        return refuse(
          request.skuId,
          "Spending not approved. No RunPod pod was created. Set an explicit approval before any rental.",
        );
      }
      if (!apiKey) {
        return refuse(request.skuId, "RUNPOD_API_KEY is missing. Even with spend approval, provisioning cannot start.");
      }
      // Hard stop: never auto-provision in-repo without a future dedicated approved runner.
      return refuse(
        request.skuId,
        "Preflight/resume path is armed, but automatic Pod creation remains disabled. Use the operator runbook after gpu:l40-preflight PASS — no automatic pod creation from the app.",
      );
    },
    async getInstance(instanceId) {
      return {
        providerId: "runpod",
        instanceId,
        skuId: "runpod-l40-48g",
        status: "stopped",
        message: "No live RunPod inventory is queried without approval. Returning safe stopped placeholder.",
      };
    },
    async stopInstance(instanceId, spendingApproved) {
      if (!spendingApproved) {
        return refuse("runpod-l40-48g", "Stop/destroy of paid resources requires explicit approval context.");
      }
      return {
        providerId: "runpod",
        instanceId,
        skuId: "runpod-l40-48g",
        status: "stopped",
        message: "Stop requested in planning mode only — no live RunPod API call was made.",
      };
    },
    async destroyInstance(instanceId, spendingApproved) {
      return this.stopInstance(instanceId, spendingApproved);
    },
  };
}
