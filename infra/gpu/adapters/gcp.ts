import type { GpuCostEstimate, GpuInfrastructureAdapter, GpuInstanceHandle, GpuSku } from "../types";

const SKUS: GpuSku[] = [
  {
    id: "gcp-a100-40g",
    label: "NVIDIA A100 40 GB (GCP future production)",
    vramGb: 40,
    providerNativeRef: "a2-highgpu-1g / similar — confirm current GCP SKU",
    notes: "Planned production path. Not used for the first Wan experiment.",
  },
  {
    id: "gcp-l4-24g",
    label: "NVIDIA L4 24 GB (GCP future production candidate)",
    vramGb: 24,
    providerNativeRef: "g2-standard-8 / similar — confirm current GCP SKU",
    notes: "Possible cost-optimized production GPU. Architecture must stay portable from RunPod.",
  },
];

/**
 * Future GCP GPU adapter stub. Same contracts as RunPod so the app never hard-codes a provider.
 * No GCP resources are created.
 */
export function createGcpGpuAdapter(): GpuInfrastructureAdapter {
  return {
    providerId: "gcp",
    listSkus() {
      return SKUS;
    },
    estimateCosts(skuId, proposedBudgetUsd): GpuCostEstimate {
      return {
        providerId: "gcp",
        skuId,
        hourlyUsd: 0,
        weightDownloadGbEstimate: 12,
        storageGbEstimate: 40,
        networkingGbEstimate: 15,
        proposedMaxBudgetUsd: proposedBudgetUsd,
        estimatedHoursAtBudget: 0,
        notes: [
          "GCP is the planned production infrastructure after Video Studio acceptance.",
          "No GCP GPU pricing is activated here; estimate after explicit approval.",
        ],
        spendingApprovedRequired: true,
      };
    },
    async createInstance(request) {
      return {
        providerId: "gcp",
        instanceId: "refused",
        skuId: request.skuId,
        status: "refused",
        message: "GCP GPU provisioning is deferred until Video Studio completion and explicit approval. No resources created.",
      } satisfies GpuInstanceHandle;
    },
    async getInstance(instanceId) {
      return {
        providerId: "gcp",
        instanceId,
        skuId: "gcp-l4-24g",
        status: "stopped",
        message: "No live GCP GPU inventory queried.",
      };
    },
    async stopInstance(instanceId) {
      return this.getInstance(instanceId);
    },
    async destroyInstance(instanceId) {
      return this.getInstance(instanceId);
    },
  };
}
