#!/usr/bin/env node
/**
 * Read-only Secure L40 ≤$8 pilot preflight.
 * Never creates Pods or other paid resources.
 *
 * Usage:
 *   npx tsx infra/gpu/l40-pilot-preflight-cli.ts
 *   npm run gpu:l40-preflight
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runL40PilotPreflight } from "./l40-pilot-preflight";
import { applyPreflightToResumeState, assertAbortAndForecastPreserved, ensureL40PilotResumeState } from "./l40-pilot-state";
import { redactSecrets } from "./secure-env";

async function main(): Promise<void> {
  const cwd = process.cwd();
  ensureL40PilotResumeState(cwd);
  const preserved = assertAbortAndForecastPreserved(cwd);

  const result = await runL40PilotPreflight({ cwd });
  const state = applyPreflightToResumeState(result, cwd);

  const outDir = resolve(cwd, ".local-media/video-acceptance");
  mkdirSync(outDir, { recursive: true });
  const outPath = resolve(outDir, "l40-pilot-preflight.json");
  writeFileSync(outPath, `${JSON.stringify(result, null, 2)}\n`, "utf8");

  // Preserve prior abort/forecast verbatim — never overwrite.
  if (!preserved.abortPresent) {
    console.warn("WARNING: l40-pilot-ABORT.json missing — expected prior abort record.");
  }
  if (!preserved.forecastPresent) {
    console.warn("WARNING: l40-pilot-cost-forecast.json missing — expected prior cost forecast.");
  } else {
    // Touch-read only to prove file remains intact (no rewrite).
    readFileSync(resolve(outDir, "l40-pilot-cost-forecast.json"), "utf8");
  }

  const summary = {
    ok: result.ok,
    blockers: result.blockers,
    projectedTotalUsd: result.pricing.projectedTotalUsd,
    hardCapUsd: result.hardCapUsd,
    runpodApiKeyPresent: result.credentials.runpodApiKeyPresent,
    spendingExecutedUsd: result.spendingExecutedUsd,
    paidResourcesCreated: result.paidResourcesCreated,
    resumeStatus: state.status,
    nextAction: result.nextAction,
    preflightPath: outPath,
    preservedAbort: preserved.abortPresent,
    preservedForecast: preserved.forecastPresent,
  };

  console.log(JSON.stringify(summary, null, 2));
  if (!result.ok) {
    console.error(redactSecrets(`L40 pilot preflight FAILED: ${result.blockers.join(", ")}`));
    process.exitCode = 2;
    return;
  }
  console.log("L40 pilot preflight PASSED — no paid resources created. Use gpu:l40-resume when ready.");
}

main().catch((error) => {
  console.error(redactSecrets(error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
});
