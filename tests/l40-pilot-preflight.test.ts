import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { parseDotEnv, redactSecrets, secretPresence, loadSecureOperatorEnv } from "../infra/gpu/secure-env";
import { resumeL40Pilot, runL40PilotPreflight, L40_PILOT_HARD_CAP_USD } from "../infra/gpu/l40-pilot-preflight";
import {
  applyPreflightToResumeState,
  assertAbortAndForecastPreserved,
  ensureL40PilotResumeState,
  L40_PILOT_ABORT_FILE,
  L40_PILOT_FORECAST_FILE,
  L40_PILOT_STATE_DIR,
} from "../infra/gpu/l40-pilot-state";

test("secure-env loads .env.local without overriding process env and never exposes secrets in redact", () => {
  const cwd = mkdtempSync(join(tmpdir(), "uas-secure-env-"));
  writeFileSync(
    join(cwd, ".env.local"),
    ['RUNPOD_API_KEY="from-file-secret-value-abcdefgh"', "HF_TOKEN=hf_file_token_value_12345678", "OTHER=keep"].join("\n"),
    "utf8",
  );
  const fromFile = loadSecureOperatorEnv({
    cwd,
    environment: { OTHER: "from-process" },
  });
  assert.equal(fromFile.RUNPOD_API_KEY, "from-file-secret-value-abcdefgh");
  assert.equal(fromFile.OTHER, "from-process");

  const processWins = loadSecureOperatorEnv({
    cwd,
    environment: { RUNPOD_API_KEY: "from-process-secret-value-xyz", OTHER: "x" },
  });
  assert.equal(processWins.RUNPOD_API_KEY, "from-process-secret-value-xyz");

  const presence = secretPresence(fromFile, "RUNPOD_API_KEY");
  assert.equal(presence.present, true);
  assert.ok(presence.length > 0);

  const redacted = redactSecrets(
    `Bearer from-file-secret-value-abcdefgh api_key=from-file-secret-value-abcdefgh leak`,
    fromFile,
  );
  assert.equal(redacted.includes("from-file-secret-value-abcdefgh"), false);
  assert.match(redacted, /REDACTED|Bearer \[REDACTED\]/i);
  assert.deepEqual(parseDotEnv("A=1\n#c\nB='two'"), { A: "1", B: "two" });
});

test("preflight aborts without paid resources when RUNPOD_API_KEY is missing", async () => {
  const result = await runL40PilotPreflight({
    environment: {},
    skipLiveQueries: true,
  });
  assert.equal(result.ok, false);
  assert.ok(result.blockers.includes("MISSING_RUNPOD_API_KEY"));
  assert.deepEqual(result.paidResourcesCreated, []);
  assert.equal(result.spendingExecutedUsd, 0);
  assert.equal(result.hardCapUsd, L40_PILOT_HARD_CAP_USD);
  assert.ok(result.pricing.projectedTotalUsd <= L40_PILOT_HARD_CAP_USD);
  assert.equal(result.nextAction, "abort");
});

test("preflight verifies auth, credit, L40 availability, and $8 cost via injected GraphQL", async () => {
  const result = await runL40PilotPreflight({
    environment: { RUNPOD_API_KEY: "test-key-not-a-real-secret-value" },
    graphql: async (query) => {
      if (query.includes("myself")) {
        return { myself: { id: "user_1", clientBalance: 12.5 } };
      }
      return {
        gpuTypes: [{ id: "NVIDIA L40", securePrice: 0.82, stockStatus: "High", memoryInGb: 48 }],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.account.authenticated, true);
  assert.equal(result.account.clientBalanceUsd, 12.5);
  assert.equal(result.availability.stockStatus, "High");
  assert.equal(result.pricing.liveSecureHourlyUsd, 0.82);
  assert.ok(result.pricing.projectedTotalUsd <= 8);
  assert.deepEqual(result.paidResourcesCreated, []);
  assert.equal(result.nextAction, "ready_awaiting_execute_flag");
  const aiGate = result.checks.find((check) => check.id === "ai_output_gate");
  assert.equal(aiGate?.ok, false);
});

test("preflight fails closed on insufficient credit, missing L40 stock, or over-cap price", async () => {
  const lowCredit = await runL40PilotPreflight({
    environment: { RUNPOD_API_KEY: "test-key-not-a-real-secret-value" },
    graphql: async (query) => {
      if (query.includes("myself")) return { myself: { id: "u", clientBalance: 0.5 } };
      return { gpuTypes: [{ id: "NVIDIA L40", securePrice: 0.82, stockStatus: "High" }] };
    },
  });
  assert.equal(lowCredit.ok, false);
  assert.ok(lowCredit.blockers.includes("INSUFFICIENT_CREDIT"));

  const noStock = await runL40PilotPreflight({
    environment: { RUNPOD_API_KEY: "test-key-not-a-real-secret-value" },
    graphql: async (query) => {
      if (query.includes("myself")) return { myself: { id: "u", clientBalance: 50 } };
      return { gpuTypes: [{ id: "NVIDIA L40", securePrice: 0.82, stockStatus: "None" }] };
    },
  });
  assert.equal(noStock.ok, false);
  assert.ok(noStock.blockers.includes("L40_SECURE_UNAVAILABLE"));

  const expensive = await runL40PilotPreflight({
    environment: { RUNPOD_API_KEY: "test-key-not-a-real-secret-value" },
    graphql: async (query) => {
      if (query.includes("myself")) return { myself: { id: "u", clientBalance: 100 } };
      return { gpuTypes: [{ id: "NVIDIA L40", securePrice: 3.5, stockStatus: "High" }] };
    },
  });
  assert.equal(expensive.ok, false);
  assert.ok(expensive.blockers.includes("PROJECTED_COST_EXCEEDS_HARD_CAP"));
});

test("resume path never creates paid resources and preserves abort/forecast artifacts", async () => {
  const cwd = mkdtempSync(join(tmpdir(), "uas-l40-resume-"));
  const evidence = join(cwd, L40_PILOT_STATE_DIR);
  mkdirSync(evidence, { recursive: true });
  writeFileSync(join(evidence, L40_PILOT_ABORT_FILE), JSON.stringify({ status: "STOPPED_SAFE_NO_SPEND" }), "utf8");
  writeFileSync(join(evidence, L40_PILOT_FORECAST_FILE), JSON.stringify({ plannedTotalUsd: 4.29 }), "utf8");

  ensureL40PilotResumeState(cwd);
  const preserved = assertAbortAndForecastPreserved(cwd);
  assert.equal(preserved.abortPresent, true);
  assert.equal(preserved.forecastPresent, true);

  const resumed = await resumeL40Pilot({
    cwd,
    environment: {},
    execute: true,
  });
  assert.equal(resumed.executed, false);
  assert.equal(resumed.preflight.ok, false);
  assert.deepEqual(resumed.preflight.paidResourcesCreated, []);

  const state = applyPreflightToResumeState(resumed.preflight, cwd);
  assert.equal(state.status, "aborted_missing_credentials");
  assert.equal(state.aiT2V, "blocked");
  assert.equal(state.aiI2V, "blocked");
  assert.equal(state.authorizedHardCapUsd, 8);
  assert.equal(existsSync(join(evidence, L40_PILOT_ABORT_FILE)), true);
  assert.equal(JSON.parse(readFileSync(join(evidence, L40_PILOT_FORECAST_FILE), "utf8")).plannedTotalUsd, 4.29);
});

test("workspace abort and cost forecast evidence files remain present", () => {
  const abort = join(process.cwd(), ".local-media", "video-acceptance", "l40-pilot-ABORT.json");
  const forecast = join(process.cwd(), ".local-media", "video-acceptance", "l40-pilot-cost-forecast.json");
  assert.equal(existsSync(abort), true);
  assert.equal(existsSync(forecast), true);
  const abortJson = JSON.parse(readFileSync(abort, "utf8")) as { spendingExecutedUsd: number; hardBlocker: { code: string } };
  const forecastJson = JSON.parse(readFileSync(forecast, "utf8")) as {
    forecastWithin8Usd: { plannedTotalUsd: number };
    authorization: { hardCapUsd: number };
  };
  assert.equal(abortJson.spendingExecutedUsd, 0);
  assert.equal(abortJson.hardBlocker.code, "MISSING_RUNPOD_API_KEY");
  assert.equal(forecastJson.authorization.hardCapUsd, 8);
  assert.ok(forecastJson.forecastWithin8Usd.plannedTotalUsd <= 8);
});
