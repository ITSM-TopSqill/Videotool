#!/usr/bin/env node
/**
 * Resumable ≤$8 Secure L40 Wan pilot controller.
 * Default: preflight only — never creates paid resources.
 *
 * Usage:
 *   npm run gpu:l40-resume
 *   L40_PILOT_EXECUTE=true npm run gpu:l40-resume   # still refuses auto Pod create; see message
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { resumeL40Pilot } from "./l40-pilot-preflight";
import { applyPreflightToResumeState, assertAbortAndForecastPreserved, ensureL40PilotResumeState } from "./l40-pilot-state";
import { redactSecrets } from "./secure-env";

async function main(): Promise<void> {
  const cwd = process.cwd();
  ensureL40PilotResumeState(cwd);
  const preserved = assertAbortAndForecastPreserved(cwd);

  const execute = process.env.L40_PILOT_EXECUTE === "true";
  const result = await resumeL40Pilot({ cwd, execute });
  const state = applyPreflightToResumeState(result.preflight, cwd);

  const outDir = resolve(cwd, ".local-media/video-acceptance");
  mkdirSync(outDir, { recursive: true });
  const outPath = resolve(outDir, "l40-pilot-resume.json");
  writeFileSync(
    outPath,
    `${JSON.stringify(
      {
        ...result,
        resumeStateStatus: state.status,
        preservedAbort: preserved.abortPresent,
        preservedForecast: preserved.forecastPresent,
        modelId: result.preflight.modelId,
        modelRevision: result.preflight.modelRevision,
        hardCapUsd: result.preflight.hardCapUsd,
        modes: result.preflight.modes,
        aiT2V: "blocked",
        aiI2V: "blocked",
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(
    JSON.stringify(
      {
        executed: result.executed,
        message: result.message,
        ok: result.preflight.ok,
        blockers: result.preflight.blockers,
        spendingExecutedUsd: 0,
        paidResourcesCreated: [],
        resumeStatus: state.status,
        outPath,
        preservedAbort: preserved.abortPresent,
        preservedForecast: preserved.forecastPresent,
      },
      null,
      2,
    ),
  );

  if (!result.preflight.ok) {
    process.exitCode = 2;
  }
}

main().catch((error) => {
  console.error(redactSecrets(error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
});
