import assert from "node:assert/strict";
import test from "node:test";
import { parseTranscriptCuesFromText, scoreHighlightsFromTranscript } from "../features/video-studio/transcript-highlights";
import { runProjectQualityCheck } from "../features/video-studio/project-quality-check";
import type { VideoProjectInput, VideoScene } from "../features/video-studio/service";

function blankScene(title: string, patch: Partial<VideoScene> = {}): VideoScene {
  return {
    title,
    durationSeconds: 5,
    visualDirection: "Wide establishing",
    narration: "Hello",
    presenterMode: "none",
    transition: "cut",
    assetReference: "asset-1",
    sourceStartSeconds: 0,
    sourceEndSeconds: null,
    shortClipPolicy: "loop",
    sourceAudioEnabled: false,
    sourceAudioVolume: 1,
    voiceoverAssetReference: "",
    captionCues: [],
    ...patch,
  };
}

function baseProject(patch: Partial<VideoProjectInput> = {}): VideoProjectInput {
  return {
    creationMode: "clip-to-video",
    title: "QA sample",
    brief: "Brief for quality check",
    researchNotes: "",
    researchClaims: [],
    reelCollection: { sourceAssetId: "", reels: [] },
    durationSeconds: 20,
    purpose: "Marketing",
    videoType: "Promo",
    visualStyle: "Clean",
    audience: "Buyers",
    industry: "General",
    location: "",
    language: "en-US",
    aspectRatio: "16:9",
    exportResolution: "HD",
    script: "Script",
    scenes: [blankScene("One"), blankScene("Two")],
    voiceoverSettings: { enabled: false, gender: "none", style: "", language: "en-US", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
    presenterSettings: { enabled: false, description: "" },
    subtitleSettings: { enabled: false, language: "en-US", style: "Clean" },
    musicSettings: { choice: "none", volume: 0.2 },
    brandingSettings: { enabled: false, brandName: "", primaryColor: "#14b8a6", logoReference: "" },
    ...patch,
  };
}

test("quality check blocks missing scene media and allows healthy projects", () => {
  const broken = runProjectQualityCheck(baseProject({
    scenes: [blankScene("Broken", { assetReference: "" })],
  }), { knownAssetIds: new Set(["asset-1"]) });
  assert.equal(broken.canRequestConventionalRender, false);
  assert.ok(broken.blockingErrors >= 1);
  const missing = broken.findings.find((item) => item.id === "media.missing_scene_asset");
  assert.ok(missing);
  assert.match(missing?.action || "", /Storyboard|media/i);

  const healthy = runProjectQualityCheck(baseProject(), { knownAssetIds: new Set(["asset-1"]) });
  assert.equal(healthy.canRequestConventionalRender, true);
  assert.equal(healthy.blockingErrors, 0);
  assert.ok(healthy.findings.some((item) => item.category === "ai_honesty"));
  assert.ok(healthy.findings.some((item) => item.id === "aspect.profile_ok"));
});

test("pasted transcript scoring is heuristic and never claims ASR", () => {
  const cues = parseTranscriptCuesFromText([
    "0,6,Welcome to our important product launch today",
    "8,14,Here is the exclusive offer for limited buyers",
    "20,24,Thanks",
  ].join("\n"));
  assert.equal(cues.length, 3);
  const highlights = scoreHighlightsFromTranscript(cues, { maxHighlights: 2, minDuration: 4 });
  assert.ok(highlights.length >= 1);
  assert.ok(highlights.every((item) => /not embedding AI|Heuristic/i.test(item.rationale)));
});
