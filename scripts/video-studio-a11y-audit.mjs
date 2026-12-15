/**
 * Static accessibility smoke checks for the Video Studio shell source.
 * Complements browser keyboard/focus review — does not replace live AT testing.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const tsx = await readFile(path.join(root, "components", "dashboard", "video-studio.tsx"), "utf8");
const css = await readFile(path.join(root, "app", "video-studio.css"), "utf8");

assert.match(tsx, /vs-skip/);
assert.match(tsx, /aria-label="Video Studio tools"/);
assert.match(tsx, /aria-label="Preview player"/);
assert.match(tsx, /aria-label="Timeline"/);
assert.match(tsx, /aria-label="Inspector"/);
assert.match(tsx, /aria-live="polite"/);
assert.match(tsx, /role="banner"/);
assert.match(tsx, /role="alert"/);
assert.match(css, /:focus-visible/);
assert.match(css, /\.vs-skip:focus/);
assert.match(css, /@media \(max-width: 720px\)/);
assert.match(tsx, /transcript-based assistance|not ASR/i);

console.log("video-studio-a11y-audit: PASS (static shell checks)");
