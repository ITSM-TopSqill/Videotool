import assert from "node:assert/strict";
import test from "node:test";
import { isStaleProjectConflict, shouldApplySaveResult } from "../features/video-studio/save-concurrency";

test("late autosave results are ignored when newer edits exist", () => {
  assert.equal(shouldApplySaveResult({
    requestEpoch: 3,
    currentEpoch: 5,
    requestProjectId: "a",
    currentProjectId: "a",
  }), false);
  assert.equal(shouldApplySaveResult({
    requestEpoch: 5,
    currentEpoch: 5,
    requestProjectId: "a",
    currentProjectId: "a",
  }), true);
  assert.equal(shouldApplySaveResult({
    requestEpoch: 5,
    currentEpoch: 5,
    requestProjectId: "a",
    currentProjectId: "b",
  }), false);
});

test("stale conflict messages are detected for recovery UI", () => {
  assert.equal(isStaleProjectConflict("This project was updated elsewhere. Reload the latest version before saving again."), true);
  assert.equal(isStaleProjectConflict("Network failed"), false);
});
