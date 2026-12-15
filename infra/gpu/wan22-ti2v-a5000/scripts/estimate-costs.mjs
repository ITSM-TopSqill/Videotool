#!/usr/bin/env node
/**
 * Prints RunPod experiment budget math. Does not call RunPod or spend money.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const estimate = JSON.parse(readFileSync(join(root, "COST_ESTIMATE.json"), "utf8"));
const pilotCap = Number(estimate.proposedPilotHardCapUsd || 8);
const ceiling = Number(process.env.GPU_EXPERIMENT_PROPOSED_BUDGET_USD || estimate.proposedMaxBudgetUsd || 25);
const rec = estimate.recommendedSku;
const hourly = rec?.hourlyUsdReference ?? 0.82;
const hoursAtPilot = hourly > 0 ? pilotCap / hourly : 0;
const hoursAtCeiling = hourly > 0 ? ceiling / hourly : 0;

console.log("Universal AI Studio — Wan 2.2 GPU cost estimate (planning only)");
console.log(JSON.stringify({
  spendingPermission: false,
  spendingApprovalRequested: false,
  recommendedSku: rec,
  proposedPilotHardCapUsd: pilotCap,
  proposedMaxBudgetUsd: ceiling,
  estimatedHoursAtPilotCap: Number(hoursAtPilot.toFixed(1)),
  estimatedHoursAtCeiling: Number(hoursAtCeiling.toFixed(1)),
  pilotCostBreakdownUsdL40: estimate.pilotCostBreakdownUsdL40,
  comparedSecureCloud: estimate.comparedSecureCloud,
  vastAiGb200: estimate.vastAiGb200,
  blockedSku: estimate.blockedSku,
  reminder: "L40 is the recommended first host on paper. $8/$25 are proposals only — not authorization.",
}, null, 2));
