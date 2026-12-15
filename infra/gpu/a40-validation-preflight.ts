/**
 * Hard spending guard for the $25 lifetime A40 Video validation programme.
 * No paid resources are created by this module — it only evaluates whether a create is allowed.
 */
import { assertNotBrowserBundle } from "./secure-env";

export const A40_LIFETIME_CAP_USD = 25;
export const A40_PRIOR_SPEND_USD = 0.34215;
export const A40_GPU_BUCKET_USD = 15;
export const A40_STORAGE_BUCKET_USD = 4;
export const A40_CONTINGENCY_USD = 5.66;
export const A40_GPU_TYPE_ID = "NVIDIA A40";
export const A40_SECURE_HOURLY_USD_REFERENCE = 0.59;
export const A40_BALANCE_FLOOR_USD = 1;
export const A40_NETWORK_VOLUME_GB = 80;
export const A40_NETWORK_VOLUME_USD_PER_GB_MONTH = 0.07;

export type A40PreflightInput = {
  balanceUsd: number;
  secureHourlyUsd: number;
  a40Availability: "HIGH" | "MEDIUM" | "LOW" | "NONE" | string;
  plannedGpuHours: number;
  includeNetworkVolumeOneDay?: boolean;
  allowL40Fallback?: boolean;
  lifetimeSpentUsd?: number;
};

export type A40PreflightResult = {
  ok: boolean;
  lifetimeCapUsd: number;
  lifetimeSpentUsd: number;
  lifetimeRemainingUsd: number;
  balanceUsd: number;
  projectedGpuUsd: number;
  projectedStorageUsd: number;
  projectedTotalUsd: number;
  contingencyProtectedUsd: number;
  maxSafeGpuHours: number;
  blockers: string[];
  warnings: string[];
  nextAction: "abort" | "ready_awaiting_execute" | "continue_nocost_need_funding";
};

export function networkVolumeOneDayUsd(gb = A40_NETWORK_VOLUME_GB) {
  return Number(((gb * A40_NETWORK_VOLUME_USD_PER_GB_MONTH) / 30).toFixed(4));
}

/**
 * Pure guard: returns whether a proposed A40 session fits lifetime + prepaid constraints.
 */
export function evaluateA40ValidationPreflight(input: A40PreflightInput): A40PreflightResult {
  assertNotBrowserBundle();
  const lifetimeSpentUsd = input.lifetimeSpentUsd ?? A40_PRIOR_SPEND_USD;
  const lifetimeRemainingUsd = Number((A40_LIFETIME_CAP_USD - lifetimeSpentUsd).toFixed(5));
  const hourly = input.secureHourlyUsd > 0 ? input.secureHourlyUsd : A40_SECURE_HOURLY_USD_REFERENCE;
  const hours = Math.max(0, input.plannedGpuHours);
  const projectedGpuUsd = Number((hourly * hours).toFixed(4));
  const projectedStorageUsd = input.includeNetworkVolumeOneDay ? networkVolumeOneDayUsd() : 0;
  const projectedTotalUsd = Number((projectedGpuUsd + projectedStorageUsd).toFixed(4));
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (input.allowL40Fallback) {
    blockers.push("L40 auto-fallback is forbidden for this programme — A40 Secure only.");
  }
  if (!input.a40Availability || String(input.a40Availability).toUpperCase() === "NONE") {
    blockers.push("A40 Secure stock is NONE — do not provision or substitute another GPU.");
  }
  if (projectedGpuUsd > A40_GPU_BUCKET_USD) {
    blockers.push(`Projected GPU $${projectedGpuUsd} exceeds GPU bucket $${A40_GPU_BUCKET_USD}.`);
  }
  if (projectedStorageUsd > A40_STORAGE_BUCKET_USD) {
    blockers.push(`Projected storage $${projectedStorageUsd} exceeds storage bucket $${A40_STORAGE_BUCKET_USD}.`);
  }
  if (lifetimeSpentUsd + projectedTotalUsd > A40_LIFETIME_CAP_USD) {
    blockers.push(`Lifetime spend would exceed $${A40_LIFETIME_CAP_USD} (spent $${lifetimeSpentUsd} + new $${projectedTotalUsd}).`);
  }
  if (projectedTotalUsd > input.balanceUsd - A40_BALANCE_FLOOR_USD) {
    blockers.push(
      `Prepaid balance $${input.balanceUsd} cannot cover projected $${projectedTotalUsd} while keeping $${A40_BALANCE_FLOOR_USD} floor. Do not auto top-up.`,
    );
  }
  if (hours <= 0) {
    blockers.push("Planned GPU hours must be > 0 for a paid session.");
  }

  const spendableWithoutContingency = Math.min(
    lifetimeRemainingUsd - A40_CONTINGENCY_USD,
    A40_GPU_BUCKET_USD,
    Math.max(0, input.balanceUsd - A40_BALANCE_FLOOR_USD),
  );
  const maxSafeGpuHours = Number((Math.max(0, spendableWithoutContingency) / hourly).toFixed(2));

  if (projectedTotalUsd > spendableWithoutContingency) {
    warnings.push(
      `Projected $${projectedTotalUsd} exceeds protected operational envelope $${spendableWithoutContingency.toFixed(2)} (lifetime remaining minus contingency, GPU bucket, and balance floor).`,
    );
  }
  if (String(input.a40Availability).toUpperCase() === "LOW") {
    warnings.push("A40 stock is LOW — create may fail; do not retry with another SKU.");
  }

  const needsFunding = projectedTotalUsd > input.balanceUsd - A40_BALANCE_FLOOR_USD
    && lifetimeSpentUsd + projectedTotalUsd <= A40_LIFETIME_CAP_USD;

  return {
    ok: blockers.length === 0,
    lifetimeCapUsd: A40_LIFETIME_CAP_USD,
    lifetimeSpentUsd,
    lifetimeRemainingUsd,
    balanceUsd: input.balanceUsd,
    projectedGpuUsd,
    projectedStorageUsd,
    projectedTotalUsd,
    contingencyProtectedUsd: A40_CONTINGENCY_USD,
    maxSafeGpuHours,
    blockers,
    warnings,
    nextAction: blockers.length
      ? (needsFunding ? "continue_nocost_need_funding" : "abort")
      : "ready_awaiting_execute",
  };
}
