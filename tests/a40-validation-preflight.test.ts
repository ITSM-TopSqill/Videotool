/**
 * No-cost fixtures for the $25 lifetime A40 spend guard.
 * These tests do not create Pods or spend money.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  A40_CONTINGENCY_USD,
  A40_LIFETIME_CAP_USD,
  A40_PRIOR_SPEND_USD,
  evaluateA40ValidationPreflight,
  networkVolumeOneDayUsd,
} from "../infra/gpu/a40-validation-preflight";

test("A40 preflight allows a reduced session within balance and lifetime", () => {
  const result = evaluateA40ValidationPreflight({
    balanceUsd: 9.65785,
    secureHourlyUsd: 0.59,
    a40Availability: "LOW",
    plannedGpuHours: 6,
    includeNetworkVolumeOneDay: true,
  });
  assert.equal(result.ok, true);
  assert.equal(result.nextAction, "ready_awaiting_execute");
  assert.ok(result.projectedTotalUsd < 5);
  assert.ok(result.lifetimeSpentUsd + result.projectedTotalUsd < A40_LIFETIME_CAP_USD);
  assert.equal(result.contingencyProtectedUsd, A40_CONTINGENCY_USD);
  assert.ok(result.warnings.some((line) => /LOW/i.test(line)));
});

test("A40 preflight blocks L40 fallback and NONE stock", () => {
  const none = evaluateA40ValidationPreflight({
    balanceUsd: 9.65785,
    secureHourlyUsd: 0.59,
    a40Availability: "NONE",
    plannedGpuHours: 2,
  });
  assert.equal(none.ok, false);
  assert.match(none.blockers.join(" "), /NONE/i);

  const l40 = evaluateA40ValidationPreflight({
    balanceUsd: 9.65785,
    secureHourlyUsd: 0.59,
    a40Availability: "LOW",
    plannedGpuHours: 2,
    allowL40Fallback: true,
  });
  assert.equal(l40.ok, false);
  assert.match(l40.blockers.join(" "), /L40/i);
});

test("A40 preflight refuses projected spend above prepaid floor", () => {
  const result = evaluateA40ValidationPreflight({
    balanceUsd: 9.65785,
    secureHourlyUsd: 0.59,
    a40Availability: "LOW",
    plannedGpuHours: 20,
    lifetimeSpentUsd: A40_PRIOR_SPEND_USD,
  });
  assert.equal(result.ok, false);
  assert.equal(result.nextAction, "continue_nocost_need_funding");
  assert.ok(result.blockers.some((line) => /Prepaid balance/i.test(line)));
});

test("network volume one-day estimate is bounded under storage bucket", () => {
  const day = networkVolumeOneDayUsd(80);
  assert.ok(day > 0.1 && day < 0.3);
});
