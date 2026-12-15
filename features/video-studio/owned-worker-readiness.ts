/**
 * Owned Wan worker readiness — no public hosted inference.
 * Does not create Pods or spend; reports what is required for a paid bootstrap.
 */

import { resolveOwnedInferenceWorkerStatus, type InferenceEnvMap } from "@/infra/gpu/owned-inference-worker";
import { isApproved } from "@/features/ai-video/adapters/approval";

export type OwnedWorkerReadiness = {
  readyForProductionJobs: boolean;
  configured: boolean;
  approvalEnabled: boolean;
  gpuSpendingApproved: boolean;
  missing: string[];
  envVars: Array<{ name: string; required: boolean; purpose: string; set: boolean }>;
  validationSteps: string[];
  paidBootstrap: {
    allowedWithoutConfirmation: false;
    note: string;
    estimatedHourlyUsd: number | null;
    requiresExplicitConfirmation: true;
  };
  honesty: string;
};

/** Explicit SaaS/CLI kinds that must not be treated as the owned Wan worker path. */
const NON_OWNED_PROVIDER_KINDS = new Set(["fal", "fal.ai", "runway", "wan21", "wan2.1"]);
const OWNED_PROVIDER_KINDS = new Set(["owned", "owned-wan", "wan22-owned"]);

/**
 * In this codebase "provider" means the approved generation backend adapter —
 * typically our owned GPU/RunPod/Wan worker — not a required paid SaaS.
 */
export function isOwnedVideoAiProviderKind(environment: InferenceEnvMap = process.env): boolean {
  const kind = (environment.VIDEO_AI_PROVIDER || "").trim().toLowerCase();
  if (OWNED_PROVIDER_KINDS.has(kind)) return true;
  if (NON_OWNED_PROVIDER_KINDS.has(kind)) return false;
  // Auto-discovery: URL+token without an explicit SaaS kind selects the owned worker.
  return Boolean(environment.OWNED_INFERENCE_WORKER_URL?.trim());
}

export function assessOwnedWorkerReadiness(environment: InferenceEnvMap = process.env): OwnedWorkerReadiness {
  const status = resolveOwnedInferenceWorkerStatus(environment);
  const approvalEnabled = isApproved("VIDEO_AI_PROVIDER_APPROVED", environment);
  const gpuSpendingApproved = isApproved("GPU_SPENDING_APPROVED", environment);
  const urlSet = Boolean(environment.OWNED_INFERENCE_WORKER_URL?.trim());
  const token = environment.OWNED_INFERENCE_WORKER_TOKEN?.trim() || "";
  const tokenOk = token.length >= 24;
  const kind = (environment.VIDEO_AI_PROVIDER || "").trim().toLowerCase();
  const providerOwned = isOwnedVideoAiProviderKind(environment);
  const kindExplicitlyOwned = OWNED_PROVIDER_KINDS.has(kind);

  const missing: string[] = [];
  if (!urlSet) missing.push("OWNED_INFERENCE_WORKER_URL");
  if (!tokenOk) missing.push("OWNED_INFERENCE_WORKER_TOKEN (≥24 chars)");
  if (!approvalEnabled) missing.push("VIDEO_AI_PROVIDER_APPROVED=true");
  if (!providerOwned) missing.push('VIDEO_AI_PROVIDER="owned" (or leave unset when OWNED_INFERENCE_WORKER_* is set)');

  const envVars = [
    {
      name: "VIDEO_AI_PROVIDER",
      required: true,
      purpose: 'Backend adapter selector — "owned" = your GPU/Wan worker (not a paid SaaS requirement). Auto-selected when OWNED_INFERENCE_WORKER_* is set.',
      set: kindExplicitlyOwned || (providerOwned && !kind),
    },
    { name: "OWNED_INFERENCE_WORKER_URL", required: true, purpose: "HTTPS base URL of self-hosted worker", set: urlSet },
    { name: "OWNED_INFERENCE_WORKER_TOKEN", required: true, purpose: "Server-only bearer token (≥24 chars)", set: tokenOk },
    { name: "VIDEO_AI_PROVIDER_APPROVED", required: true, purpose: "Explicit approval gate for production AI jobs", set: approvalEnabled },
    { name: "GPU_SPENDING_APPROVED", required: false, purpose: "Alternate spend gate; still required for creating paid Pods", set: gpuSpendingApproved },
  ];

  const readyForProductionJobs = status.configured && approvalEnabled && providerOwned;

  return {
    readyForProductionJobs,
    configured: status.configured,
    approvalEnabled,
    gpuSpendingApproved,
    missing,
    envVars,
    validationSteps: [
      "Confirm worker Docker image builds from infra/gpu/wan22-ti2v-a5000 (no public gen endpoints).",
      "Set OWNED_INFERENCE_WORKER_URL + OWNED_INFERENCE_WORKER_TOKEN on the app server only.",
      "GET {WORKER}/health (or documented health route) returns ok with auth.",
      "Set VIDEO_AI_PROVIDER=owned and VIDEO_AI_PROVIDER_APPROVED=true only after live health passes.",
      "Run npm run video:ai-verify, then submit a TEXT_TO_VIDEO job; verify SUCCEEDED + downloadable MP4.",
      "Before any paid GPU bootstrap: quote hourly cost, check Secure stock, confirm prepaid balance, stop for explicit confirmation.",
    ],
    paidBootstrap: {
      allowedWithoutConfirmation: false,
      requiresExplicitConfirmation: true,
      estimatedHourlyUsd: 0.59,
      note: "A40 Secure ≈ $0.59/hr when in stock. Do not create a Pod until cost, stock, and balance are confirmed with the user.",
    },
    honesty: readyForProductionJobs
      ? "Owned worker URL+token+approvals present. Live inference still depends on a healthy remote worker host. Provider here means your owned GPU adapter, not SaaS."
      : `Production AI jobs must refuse: ${missing.join(", ") || status.message}. ${status.message}`,
  };
}

/** Hard refuse helper for generation job entrypoints. */
export function assertOwnedWorkerReadyForProductionJob(environment: InferenceEnvMap = process.env) {
  const readiness = assessOwnedWorkerReadiness(environment);
  if (!readiness.readyForProductionJobs) {
    throw new Error(
      `Owned Wan production job refused: ${readiness.missing.join(", ") || "worker not ready"}. No public inference endpoint was used.`,
    );
  }
  return readiness;
}
