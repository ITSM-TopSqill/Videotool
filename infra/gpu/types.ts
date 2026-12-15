/**
 * Portable GPU infrastructure contracts.
 * Application code must depend on these interfaces — never on RunPod- or GCP-specific APIs.
 */

export type GpuProviderId = "runpod" | "gcp" | "local-dev" | "none";

export type GpuSku = {
  id: string;
  label: string;
  vramGb: number;
  providerNativeRef?: string;
  notes: string;
};

export type GpuInstanceRequest = {
  skuId: string;
  /** Soft spend ceiling for this experiment in USD. Not permission to spend. */
  proposedBudgetUsd?: number;
  /** When false (default), adapters must refuse to create paid resources. */
  spendingApproved: boolean;
  labels?: Record<string, string>;
};

export type GpuInstanceHandle = {
  providerId: GpuProviderId;
  instanceId: string;
  skuId: string;
  status: "planned" | "provisioning" | "running" | "stopping" | "stopped" | "failed" | "refused";
  publicWorkerUrl?: string | null;
  hourlyUsdEstimate?: number | null;
  message: string;
};

export type GpuCostEstimate = {
  providerId: GpuProviderId;
  skuId: string;
  hourlyUsd: number;
  weightDownloadGbEstimate: number;
  storageGbEstimate: number;
  networkingGbEstimate: number;
  proposedMaxBudgetUsd: number;
  estimatedHoursAtBudget: number;
  notes: string[];
  spendingApprovedRequired: true;
};

/** Lifecycle ops for ephemeral GPU hosts. Must no-op / refuse without spendingApproved. */
export type GpuInfrastructureAdapter = {
  providerId: GpuProviderId;
  listSkus(): GpuSku[];
  estimateCosts(skuId: string, proposedBudgetUsd: number): GpuCostEstimate;
  /**
   * Creates a GPU instance only when spendingApproved === true.
   * Without approval, returns status "refused" and performs no network provisioning.
   */
  createInstance(request: GpuInstanceRequest): Promise<GpuInstanceHandle>;
  getInstance(instanceId: string): Promise<GpuInstanceHandle>;
  stopInstance(instanceId: string, spendingApproved: boolean): Promise<GpuInstanceHandle>;
  destroyInstance(instanceId: string, spendingApproved: boolean): Promise<GpuInstanceHandle>;
};

/**
 * Our owned inference worker protocol (HTTP), portable across GPU hosts.
 * This is NOT a third-party hosted video-generation API.
 */
export type OwnedInferenceJobRequest = {
  mode: "TEXT_TO_VIDEO" | "IMAGE_TO_VIDEO";
  prompt: string;
  negativePrompt?: string;
  durationSeconds: number;
  aspectRatio: string;
  resolution: string;
  sourceImageUrl?: string;
  idempotencyKey: string;
  /** Tenant/workspace owner for job isolation on the worker. Never a browser-exposed secret. */
  ownerId?: string;
};

export type OwnedInferenceJobStatus = {
  jobId: string;
  state: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  progress: number;
  message?: string;
  outputUrl?: string;
};

export type OwnedInferenceWorkerClient = {
  submit(request: OwnedInferenceJobRequest): Promise<{ jobId: string }>;
  getJob(jobId: string, ownerId?: string): Promise<OwnedInferenceJobStatus>;
  cancel(jobId: string, ownerId?: string): Promise<void>;
  /** Stage an I2V still onto the worker host; returns a worker-local path. */
  uploadAsset(input: {
    ownerId: string;
    filename: string;
    bytes: Uint8Array;
  }): Promise<{ sourceImageUrl: string }>;
  /** Authenticated MP4 download (prefer over file:// outputUrl). */
  downloadOutput(jobId: string, ownerId: string): Promise<AsyncIterable<Uint8Array>>;
};
