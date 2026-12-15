import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { L40PreflightResult } from "./l40-pilot-preflight";
import {
  L40_MODEL_ID,
  L40_MODEL_REVISION,
  L40_PILOT_HARD_CAP_USD,
  L40_SKU_ID,
} from "./l40-pilot-preflight";

export const L40_PILOT_STATE_DIR = ".local-media/video-acceptance";
export const L40_PILOT_STATE_FILE = "l40-pilot-resume-state.json";
export const L40_PILOT_ABORT_FILE = "l40-pilot-ABORT.json";
export const L40_PILOT_FORECAST_FILE = "l40-pilot-cost-forecast.json";

export type L40PilotResumeState = {
  schemaVersion: 1;
  pilotId: "wan22-ti2v-l40-8usd";
  status: "aborted_missing_credentials" | "preflight_failed" | "preflight_ready" | "blocked_until_genuine_ai_mp4";
  authorizedHardCapUsd: typeof L40_PILOT_HARD_CAP_USD;
  skuId: typeof L40_SKU_ID;
  modelId: typeof L40_MODEL_ID;
  modelRevision: typeof L40_MODEL_REVISION;
  modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"];
  spendingExecutedUsd: number;
  paidResourcesCreated: string[];
  preservedArtifacts: {
    abortRecord: string;
    costForecast: string;
  };
  lastPreflightAt: string | null;
  lastBlockers: string[];
  aiT2V: "blocked";
  aiI2V: "blocked";
  notes: string[];
};

function statePath(cwd: string): string {
  return resolve(cwd, L40_PILOT_STATE_DIR, L40_PILOT_STATE_FILE);
}

export function loadL40PilotResumeState(cwd = process.cwd()): L40PilotResumeState | null {
  const path = statePath(cwd);
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8")) as L40PilotResumeState;
}

export function ensureL40PilotResumeState(cwd = process.cwd()): L40PilotResumeState {
  const existing = loadL40PilotResumeState(cwd);
  if (existing) return existing;
  const initial: L40PilotResumeState = {
    schemaVersion: 1,
    pilotId: "wan22-ti2v-l40-8usd",
    status: "aborted_missing_credentials",
    authorizedHardCapUsd: L40_PILOT_HARD_CAP_USD,
    skuId: L40_SKU_ID,
    modelId: L40_MODEL_ID,
    modelRevision: L40_MODEL_REVISION,
    modes: ["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"],
    spendingExecutedUsd: 0,
    paidResourcesCreated: [],
    preservedArtifacts: {
      abortRecord: `${L40_PILOT_STATE_DIR}/${L40_PILOT_ABORT_FILE}`,
      costForecast: `${L40_PILOT_STATE_DIR}/${L40_PILOT_FORECAST_FILE}`,
    },
    lastPreflightAt: null,
    lastBlockers: ["MISSING_RUNPOD_API_KEY"],
    aiT2V: "blocked",
    aiI2V: "blocked",
    notes: [
      "User approved a single Secure L40 Wan 2.2 pilot with $8 cumulative hard cap.",
      "Prior run aborted before Pod creation because RUNPOD_API_KEY was missing ($0 spend).",
      "Do not change model, scope, or budget on resume.",
      "AI T2V/I2V stay blocked until genuine inference + output validation succeed.",
    ],
  };
  persistL40PilotResumeState(initial, cwd);
  return initial;
}

export function persistL40PilotResumeState(state: L40PilotResumeState, cwd = process.cwd()): string {
  const path = statePath(cwd);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, "utf8");
  return path;
}

export function applyPreflightToResumeState(
  preflight: L40PreflightResult,
  cwd = process.cwd(),
): L40PilotResumeState {
  const state = ensureL40PilotResumeState(cwd);
  state.lastPreflightAt = new Date().toISOString();
  state.lastBlockers = preflight.blockers;
  state.spendingExecutedUsd = 0;
  state.paidResourcesCreated = [];
  state.aiT2V = "blocked";
  state.aiI2V = "blocked";
  if (!preflight.ok) {
    state.status = preflight.blockers.includes("MISSING_RUNPOD_API_KEY")
      ? "aborted_missing_credentials"
      : "preflight_failed";
  } else {
    state.status = "preflight_ready";
  }
  persistL40PilotResumeState(state, cwd);
  return state;
}

export function assertAbortAndForecastPreserved(cwd = process.cwd()): {
  abortPresent: boolean;
  forecastPresent: boolean;
} {
  const abortPresent = existsSync(resolve(cwd, L40_PILOT_STATE_DIR, L40_PILOT_ABORT_FILE));
  const forecastPresent = existsSync(resolve(cwd, L40_PILOT_STATE_DIR, L40_PILOT_FORECAST_FILE));
  return { abortPresent, forecastPresent };
}
