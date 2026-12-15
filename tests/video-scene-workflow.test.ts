/**
 * No-cost fixtures for scene narration apply, duration clamp, and scene-index prompt encoding.
 * Not proof of genuine AI inference.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  clampGenerationDurationSeconds,
  encodeSceneIndexInPrompt,
  parseSceneIndexFromPrompt,
} from "../features/video-studio/generation-jobs";
import { coerceExportResolutionForProvider } from "../features/video-studio/generation-limits";
import { applyScriptToSceneNarrations, fitSceneDurationsToTarget } from "../features/video-studio/scenes";
import { getRenderDimensions } from "../features/video-studio/ffmpeg-renderer";
import { runProjectQualityCheck } from "../features/video-studio/project-quality-check";
import type { VideoScene } from "../features/video-studio/service";
import { inferDefaultRole } from "../features/video-studio/media-roles";

function scene(partial: Partial<VideoScene> & Pick<VideoScene, "title">): VideoScene {
  return {
    title: partial.title,
    durationSeconds: partial.durationSeconds ?? 10,
    narration: partial.narration ?? "",
    visualDirection: partial.visualDirection ?? "",
    presenterMode: partial.presenterMode ?? "none",
    assetReference: partial.assetReference ?? "",
    voiceoverAssetReference: partial.voiceoverAssetReference ?? "",
    sourceAudioEnabled: partial.sourceAudioEnabled ?? false,
    sourceAudioVolume: partial.sourceAudioVolume ?? 0.75,
    sourceStartSeconds: partial.sourceStartSeconds ?? 0,
    sourceEndSeconds: partial.sourceEndSeconds ?? null,
    shortClipPolicy: partial.shortClipPolicy ?? "loop",
    captionCues: partial.captionCues ?? [],
    transition: partial.transition ?? "cut",
    generationStatus: partial.generationStatus ?? "not_requested",
  };
}

test("applyScriptToSceneNarrations distributes script beats", () => {
  const scenes = [scene({ title: "A" }), scene({ title: "B" }), scene({ title: "C" })];
  const next = applyScriptToSceneNarrations(scenes, "Hello world. Second beat. Third beat.");
  assert.equal(next[0].narration.includes("Hello"), true);
  assert.equal(next[1].narration.includes("Second"), true);
  assert.equal(next[2].narration.includes("Third"), true);
});

test("clampGenerationDurationSeconds respects owned Wan 5s first bar", () => {
  assert.equal(clampGenerationDurationSeconds(10, 5), 5);
  assert.equal(clampGenerationDurationSeconds(3, 5), 3);
  assert.equal(clampGenerationDurationSeconds(0, 5), 1);
});

test("coerceExportResolutionForProvider remaps FULL_HD/4K to owned Wan HD", () => {
  assert.equal(coerceExportResolutionForProvider("FULL_HD", ["HD"]), "HD");
  assert.equal(coerceExportResolutionForProvider("4K", ["HD"]), "HD");
  assert.equal(coerceExportResolutionForProvider("HD", ["HD"]), "HD");
  assert.equal(coerceExportResolutionForProvider("FULL_HD", ["HD", "FULL_HD"]), "FULL_HD");
  assert.equal(coerceExportResolutionForProvider("4K", ["HD", "FULL_HD"]), "FULL_HD");
});

test("scene index prompt encode/parse round-trip", () => {
  const encoded = encodeSceneIndexInPrompt("Make the product sparkle", 2);
  assert.match(encoded, /\[uas-scene-index:2\]/);
  assert.equal(parseSceneIndexFromPrompt(encoded), 2);
  assert.equal(parseSceneIndexFromPrompt("plain prompt"), null);
});

test("style-reference role inference and export pixel preflight finding", () => {
  assert.equal(inferDefaultRole("image/png", "anime-style-board.png"), "style-reference");
  const dims = getRenderDimensions("9:16", "HD");
  assert.equal(dims.width, 720);
  assert.equal(dims.height, 1280);
  const report = runProjectQualityCheck({
    creationMode: "text-to-video",
    title: "QA pixels",
    brief: "Brief with enough characters for validation rules here.",
    researchNotes: "",
    researchClaims: [],
    reelCollection: { sourceAssetId: "", reels: [] },
    durationSeconds: 10,
    purpose: "Test",
    videoType: "Social",
    visualStyle: "Clean",
    audience: "General",
    industry: "General Business",
    location: "",
    language: "English",
    aspectRatio: "9:16",
    exportResolution: "HD",
    script: "Hi",
    scenes: [scene({ title: "One", durationSeconds: 10, assetReference: "11111111-1111-4111-8111-111111111111" })],
    voiceoverSettings: { enabled: false, gender: "female", style: "Clear", language: "English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
    presenterSettings: { enabled: false, description: "" },
    subtitleSettings: { enabled: false, language: "English", style: "Clean" },
    musicSettings: { choice: "none", volume: 0.2 },
    brandingSettings: { enabled: false, brandName: "", primaryColor: "#4f46e5", logoReference: "" },
  }, { knownAssetIds: new Set(["11111111-1111-4111-8111-111111111111"]) });
  assert.ok(report.findings.some((finding) => finding.id === "export.expected_pixels"));
});

test("fitSceneDurationsToTarget remains available for storyboard edit", () => {
  const fitted = fitSceneDurationsToTarget([scene({ title: "A", durationSeconds: 5 }), scene({ title: "B", durationSeconds: 5 })], 20);
  assert.equal(fitted.reduce((sum, item) => sum + item.durationSeconds, 0), 20);
});
