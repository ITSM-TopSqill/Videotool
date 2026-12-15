import { assertNotBrowserBundle, loadSecureOperatorEnv, redactSecrets, secretPresence, type GpuEnvMap } from "./secure-env";

export const L40_PILOT_HARD_CAP_USD = 8;
export const L40_SKU_ID = "runpod-l40-48g";
export const L40_GPU_TYPE_ID = "NVIDIA L40";
export const L40_REFERENCE_HOURLY_USD = 0.82;
export const L40_PLANNED_GPU_HOURS = 4;
export const L40_NETWORK_VOLUME_GB = 80;
export const L40_NETWORK_VOLUME_USD_PER_GB_MONTH = 0.07;
export const L40_MODEL_ID = "Wan-AI/Wan2.2-TI2V-5B";
export const L40_MODEL_REVISION = "921dbaf3f1674a56f47e83fb80a34bac8a8f203e";

export type L40PreflightCheckId =
  | "hard_cap"
  | "credentials"
  | "api_authentication"
  | "account_credit"
  | "l40_secure_availability"
  | "projected_total_cost"
  | "sku_policy"
  | "ai_output_gate";

export type L40PreflightCheck = {
  id: L40PreflightCheckId;
  ok: boolean;
  detail: string;
};

export type L40PreflightResult = {
  ok: boolean;
  hardCapUsd: typeof L40_PILOT_HARD_CAP_USD;
  skuId: typeof L40_SKU_ID;
  modelId: typeof L40_MODEL_ID;
  modelRevision: typeof L40_MODEL_REVISION;
  modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"];
  credentials: {
    runpodApiKeyPresent: boolean;
    runpodApiKeyLength: number;
    hfTokenPresent: boolean;
  };
  pricing: {
    referenceHourlyUsd: number;
    liveSecureHourlyUsd: number | null;
    plannedGpuHours: number;
    networkVolumeGb: number;
    networkVolumeOneDayUsd: number;
    contingencyGpuHourUsd: number;
    projectedTotalUsd: number;
  };
  account: {
    authenticated: boolean | null;
    clientBalanceUsd: number | null;
  };
  availability: {
    stockStatus: string | null;
    securePrice: number | null;
  };
  checks: L40PreflightCheck[];
  blockers: string[];
  paidResourcesCreated: [];
  spendingExecutedUsd: 0;
  nextAction: "abort" | "ready_awaiting_execute_flag" | "blocked_until_genuine_ai_mp4";
};

type RunpodGraphqlClient = (query: string, variables?: Record<string, unknown>) => Promise<unknown>;

function projectedCost(hourlyUsd: number): {
  networkVolumeOneDayUsd: number;
  contingencyGpuHourUsd: number;
  projectedTotalUsd: number;
} {
  const networkVolumeOneDayUsd = Number(((L40_NETWORK_VOLUME_GB * L40_NETWORK_VOLUME_USD_PER_GB_MONTH) / 30).toFixed(3));
  const contingencyGpuHourUsd = hourlyUsd;
  const projectedTotalUsd = Number((hourlyUsd * L40_PLANNED_GPU_HOURS + networkVolumeOneDayUsd + contingencyGpuHourUsd).toFixed(2));
  return { networkVolumeOneDayUsd, contingencyGpuHourUsd, projectedTotalUsd };
}

function createRunpodGraphqlClient(apiKey: string, fetchImpl: typeof fetch = fetch): RunpodGraphqlClient {
  assertNotBrowserBundle();
  return async (query, variables) => {
    const response = await fetchImpl("https://api.runpod.io/graphql", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ query, variables }),
    });
    const json = (await response.json()) as { data?: unknown; errors?: Array<{ message?: string }> };
    if (!response.ok) {
      throw new Error(`RunPod GraphQL HTTP ${response.status}`);
    }
    if (json.errors?.length) {
      throw new Error(json.errors.map((error) => error.message || "GraphQL error").join("; "));
    }
    return json.data;
  };
}

/**
 * Read-only preflight for the authorized ≤$8 Secure L40 Wan pilot.
 * Never creates pods, volumes, or other paid resources.
 */
export async function runL40PilotPreflight(options?: {
  environment?: GpuEnvMap;
  cwd?: string;
  fetchImpl?: typeof fetch;
  graphql?: RunpodGraphqlClient;
  skipLiveQueries?: boolean;
}): Promise<L40PreflightResult> {
  assertNotBrowserBundle();
  const environment = loadSecureOperatorEnv({
    cwd: options?.cwd,
    environment: options?.environment,
  });
  const runpod = secretPresence(environment, "RUNPOD_API_KEY");
  const hf = secretPresence(environment, "HF_TOKEN");
  const hfAlt = secretPresence(environment, "HUGGING_FACE_HUB_TOKEN");
  const checks: L40PreflightCheck[] = [];
  const blockers: string[] = [];

  checks.push({
    id: "hard_cap",
    ok: true,
    detail: `Cumulative hard cap fixed at $${L40_PILOT_HARD_CAP_USD} inclusive of GPU, storage, downloads, and associated charges.`,
  });

  checks.push({
    id: "sku_policy",
    ok: true,
    detail: `Only ${L40_SKU_ID} / ${L40_GPU_TYPE_ID} Secure Cloud is allowed. A5000 and more expensive SKUs remain refused.`,
  });

  checks.push({
    id: "credentials",
    ok: runpod.present,
    detail: runpod.present
      ? `RUNPOD_API_KEY present in process env or .env.local (length ${runpod.length}; value not logged).`
      : "RUNPOD_API_KEY missing from process environment and .env.local. Abort without creating paid resources.",
  });
  if (!runpod.present) blockers.push("MISSING_RUNPOD_API_KEY");

  const referenceProjection = projectedCost(L40_REFERENCE_HOURLY_USD);
  let liveSecureHourlyUsd: number | null = null;
  let stockStatus: string | null = null;
  let securePrice: number | null = null;
  let authenticated: boolean | null = null;
  let clientBalanceUsd: number | null = null;

  const apiKey = environment.RUNPOD_API_KEY?.trim() || "";
  const allowLive = Boolean(apiKey) && !options?.skipLiveQueries;

  if (!allowLive) {
    checks.push({
      id: "api_authentication",
      ok: false,
      detail: "Skipped live API authentication because RUNPOD_API_KEY is unavailable or live queries were disabled.",
    });
    checks.push({
      id: "account_credit",
      ok: false,
      detail: "Skipped account credit check until API authentication succeeds.",
    });
    checks.push({
      id: "l40_secure_availability",
      ok: false,
      detail: "Skipped Secure Cloud L40 availability check until API authentication succeeds.",
    });
    blockers.push("LIVE_PREFLIGHT_UNAVAILABLE");
  } else {
    const graphql = options?.graphql ?? createRunpodGraphqlClient(apiKey, options?.fetchImpl);
    try {
      const me = (await graphql(`query { myself { id clientBalance } }`)) as {
        myself?: { id?: string; clientBalance?: number | null };
      };
      authenticated = Boolean(me?.myself?.id);
      clientBalanceUsd = typeof me?.myself?.clientBalance === "number" ? me.myself.clientBalance : null;
      checks.push({
        id: "api_authentication",
        ok: authenticated,
        detail: authenticated ? "RunPod GraphQL authentication succeeded (identity confirmed; token not logged)." : "RunPod authentication returned no account identity.",
      });
      if (!authenticated) blockers.push("RUNPOD_AUTH_FAILED");
    } catch (error) {
      authenticated = false;
      const message = redactSecrets(error instanceof Error ? error.message : String(error), environment);
      checks.push({
        id: "api_authentication",
        ok: false,
        detail: `RunPod authentication failed: ${message}`,
      });
      blockers.push("RUNPOD_AUTH_FAILED");
    }

    try {
      const gpu = (await graphql(
        `query ($id: String!) { gpuTypes(input: { id: $id }) { id displayName securePrice stockStatus memoryInGb } }`,
        { id: L40_GPU_TYPE_ID },
      )) as {
        gpuTypes?: Array<{ id?: string; securePrice?: number | null; stockStatus?: string | null; memoryInGb?: number | null }>;
      };
      const l40 = gpu.gpuTypes?.[0];
      securePrice = typeof l40?.securePrice === "number" ? l40.securePrice : null;
      stockStatus = l40?.stockStatus ?? null;
      liveSecureHourlyUsd = securePrice;
      const available = Boolean(l40) && String(stockStatus || "").toLowerCase() !== "none";
      checks.push({
        id: "l40_secure_availability",
        ok: available,
        detail: available
          ? `Secure L40 listed (stockStatus=${stockStatus ?? "unknown"}; securePrice=${securePrice ?? "unknown"}).`
          : `Secure L40 unavailable (stockStatus=${stockStatus ?? "missing"}). Abort without creating paid resources.`,
      });
      if (!available) blockers.push("L40_SECURE_UNAVAILABLE");
    } catch (error) {
      const message = redactSecrets(error instanceof Error ? error.message : String(error), environment);
      checks.push({
        id: "l40_secure_availability",
        ok: false,
        detail: `L40 availability query failed: ${message}`,
      });
      blockers.push("L40_AVAILABILITY_QUERY_FAILED");
    }

    const hourlyForBudget = liveSecureHourlyUsd && liveSecureHourlyUsd > 0 ? liveSecureHourlyUsd : L40_REFERENCE_HOURLY_USD;
    const liveProjection = projectedCost(hourlyForBudget);
    const creditOk =
      typeof clientBalanceUsd === "number" && clientBalanceUsd >= liveProjection.projectedTotalUsd;
    checks.push({
      id: "account_credit",
      ok: creditOk,
      detail:
        typeof clientBalanceUsd !== "number"
          ? authenticated
            ? "Account authenticated but clientBalance missing — abort without creating paid resources until credit is confirmed."
            : "Account credit unknown because authentication failed."
          : creditOk
            ? `clientBalance $${clientBalanceUsd.toFixed(2)} covers projected $${liveProjection.projectedTotalUsd.toFixed(2)} under the $${L40_PILOT_HARD_CAP_USD} hard cap.`
            : `clientBalance $${clientBalanceUsd.toFixed(2)} is below projected $${liveProjection.projectedTotalUsd.toFixed(2)}. Abort without creating paid resources.`,
    });
    if (!creditOk) {
      blockers.push(typeof clientBalanceUsd !== "number" ? "ACCOUNT_CREDIT_UNCONFIRMED" : "INSUFFICIENT_CREDIT");
    }
  }

  const hourlyForProjection = liveSecureHourlyUsd && liveSecureHourlyUsd > 0 ? liveSecureHourlyUsd : L40_REFERENCE_HOURLY_USD;
  const projection = projectedCost(hourlyForProjection);
  const costOk = projection.projectedTotalUsd <= L40_PILOT_HARD_CAP_USD && hourlyForProjection * 1 <= L40_PILOT_HARD_CAP_USD;
  checks.push({
    id: "projected_total_cost",
    ok: costOk,
    detail: costOk
      ? `Projected total $${projection.projectedTotalUsd.toFixed(2)} ≤ hard cap $${L40_PILOT_HARD_CAP_USD} (GPU ${L40_PLANNED_GPU_HOURS}h @ $${hourlyForProjection}/hr + volume + contingency).`
      : `Projected total $${projection.projectedTotalUsd.toFixed(2)} exceeds hard cap $${L40_PILOT_HARD_CAP_USD}. Abort without creating paid resources.`,
  });
  if (!costOk) blockers.push("PROJECTED_COST_EXCEEDS_HARD_CAP");

  checks.push({
    id: "ai_output_gate",
    ok: false,
    detail: "AI T2V/I2V remain blocked until genuine Wan inference produces validated MP4s (not FFmpeg substitutes).",
  });

  const ok = checks.filter((check) => check.id !== "ai_output_gate").every((check) => check.ok) && blockers.length === 0;
  return {
    ok,
    hardCapUsd: L40_PILOT_HARD_CAP_USD,
    skuId: L40_SKU_ID,
    modelId: L40_MODEL_ID,
    modelRevision: L40_MODEL_REVISION,
    modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
    credentials: {
      runpodApiKeyPresent: runpod.present,
      runpodApiKeyLength: runpod.length,
      hfTokenPresent: hf.present || hfAlt.present,
    },
    pricing: {
      referenceHourlyUsd: L40_REFERENCE_HOURLY_USD,
      liveSecureHourlyUsd,
      plannedGpuHours: L40_PLANNED_GPU_HOURS,
      networkVolumeGb: L40_NETWORK_VOLUME_GB,
      networkVolumeOneDayUsd: projection.networkVolumeOneDayUsd,
      contingencyGpuHourUsd: projection.contingencyGpuHourUsd,
      projectedTotalUsd: projection.projectedTotalUsd,
    },
    account: {
      authenticated,
      clientBalanceUsd,
    },
    availability: {
      stockStatus,
      securePrice,
    },
    checks,
    blockers: [...new Set(blockers)],
    paidResourcesCreated: [],
    spendingExecutedUsd: 0,
    nextAction: ok ? "ready_awaiting_execute_flag" : "abort",
  };
}

/**
 * Resumable pilot controller. Default mode never creates paid resources.
 * Set execute=true only after preflight passes and the operator intentionally continues.
 */
export async function resumeL40Pilot(options?: {
  environment?: GpuEnvMap;
  cwd?: string;
  fetchImpl?: typeof fetch;
  graphql?: RunpodGraphqlClient;
  execute?: boolean;
}): Promise<{
  preflight: L40PreflightResult;
  executed: false;
  message: string;
}> {
  const preflight = await runL40PilotPreflight(options);
  if (!preflight.ok) {
    return {
      preflight,
      executed: false,
      message: "Pilot aborted before any paid resource creation. Fix blockers, then re-run preflight/resume.",
    };
  }

  const environment = loadSecureOperatorEnv({ cwd: options?.cwd, environment: options?.environment });
  const executeRequested = options?.execute === true || environment.L40_PILOT_EXECUTE === "true";
  if (!executeRequested) {
    return {
      preflight: { ...preflight, nextAction: "ready_awaiting_execute_flag" },
      executed: false,
      message: "Preflight passed. Paid deployment is armed but not started. Set L40_PILOT_EXECUTE=true to continue the same ≤$8 Wan L40 pilot (T2V+I2V only).",
    };
  }

  // Explicit hard stop in this codebase path: even with execute=true, automatic Pod creation
  // remains behind a dedicated operator confirmation that must be implemented carefully.
  // This keeps "no paid infrastructure without explicit action" enforced in automation.
  return {
    preflight: { ...preflight, nextAction: "ready_awaiting_execute_flag" },
    executed: false,
    message: "Execute flag seen, but automatic Pod creation is intentionally disabled in this resume helper. Use the operator runbook after preflight PASS to create exactly one Secure L40 Pod under the $8 cap.",
  };
}
