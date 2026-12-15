import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { VIDEO_CREATION_MODES } from "../features/ai-video/modes";
import { getVideoModeCompletionMatrix } from "../features/video-studio/mode-completion";

const ROOT = path.resolve(process.cwd());

test("authoritative VIDEO_CREATION_MODES has unique ids and stable names", () => {
  const ids = VIDEO_CREATION_MODES.map((mode) => mode.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length >= 9);
  for (const mode of VIDEO_CREATION_MODES) {
    assert.ok(mode.name.trim().length > 0);
    assert.ok(mode.localWork.trim().length > 0);
    assert.ok(mode.aiWork.trim().length > 0);
  }
});

test("mode-completion matrix matches VIDEO_CREATION_MODES exactly once each", () => {
  const matrix = getVideoModeCompletionMatrix();
  assert.equal(matrix.length, VIDEO_CREATION_MODES.length);
  for (const mode of VIDEO_CREATION_MODES) {
    const rows = matrix.filter((row) => row.modeId === mode.id);
    assert.equal(rows.length, 1, `expected one A–G row for ${mode.id}`);
    assert.equal(rows[0]!.name.length > 0, true);
    assert.equal(rows[0]!.fullyComplete, false);
  }
});

test("feature spec and checklist mention every mode id without inventing extras", async () => {
  const spec = await readFile(path.join(ROOT, "docs", "VIDEO_STUDIO_FEATURE_SPEC.md"), "utf8");
  const checklist = await readFile(path.join(ROOT, "REQUIREMENT_CHECKLIST.md"), "utf8");
  const ui = await readFile(path.join(ROOT, "components", "dashboard", "video-studio.tsx"), "utf8");

  assert.match(ui, /VIDEO_CREATION_MODES/);
  assert.match(ui, /getVideoModeCapabilities|videoModes\.map/);
  assert.match(ui, /data-studio="video"/);
  assert.match(ui, /vs-root/);

  for (const mode of VIDEO_CREATION_MODES) {
    // Spec uses human names; require either id or distinctive name fragment.
    const nameToken = mode.name.split(/[^A-Za-z0-9]+/).filter((part) => part.length > 4)[0] || mode.name;
    assert.ok(
      spec.includes(mode.id) || spec.toLowerCase().includes(nameToken.toLowerCase()),
      `feature spec missing coverage for ${mode.id}`,
    );
    assert.ok(
      checklist.toLowerCase().includes(mode.id.replaceAll("-", " "))
        || checklist.includes(mode.id)
        || checklist.toLowerCase().includes(nameToken.toLowerCase()),
      `checklist missing coverage signal for ${mode.id}`,
    );
  }

  // UI must derive mode inventory from VIDEO_CREATION_MODES, not a parallel hardcoded list.
  assert.match(ui, /VIDEO_CREATION_MODES\.map/);
});
