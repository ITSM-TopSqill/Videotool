import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildMultiTrackTimeline,
  sceneIndexAtPlayhead,
  snapPlayheadToNearestSceneStart,
} from "../features/video-studio/editing";
import {
  assignKitAssetsToScenes,
  describeConventionalProductionReadiness,
  seedCaptionsFromNarration,
} from "../features/video-studio/production-edit-helpers";
import { emptyTimelineSettings } from "../features/video-studio/timeline-settings";
import type { VideoScene } from "../features/video-studio/service";
import type { ProductionMediaKit } from "../features/video-studio/media-roles";

function scene(partial: Partial<VideoScene> & Pick<VideoScene, "title">): VideoScene {
  return {
    narration: "",
    visualDirection: "",
    presenterMode: "none",
    assetReference: "",
    voiceoverAssetReference: "",
    sourceAudioEnabled: false,
    sourceAudioVolume: 0.75,
    sourceStartSeconds: 0,
    sourceEndSeconds: null,
    shortClipPolicy: "loop",
    captionCues: [],
    transition: "cut",
    durationSeconds: 5,
    ...partial,
  };
}

test("assignKitAssetsToScenes honors sceneIndexes then fills empties", () => {
  const kit: ProductionMediaKit = {
    selected: [
      { assetId: "11111111-1111-4111-8111-111111111111", role: "primary-image", sceneIndexes: [1] },
      { assetId: "22222222-2222-4222-8222-222222222222", role: "b-roll-video" },
      { assetId: "33333333-3333-4333-8333-333333333333", role: "voice-audio", sceneIndexes: [0] },
    ],
  };
  const scenes = [
    scene({ title: "A" }),
    scene({ title: "B" }),
    scene({ title: "C" }),
  ];
  const next = assignKitAssetsToScenes(scenes, kit);
  assert.equal(next[1]?.assetReference, "11111111-1111-4111-8111-111111111111");
  assert.equal(next[0]?.voiceoverAssetReference, "33333333-3333-4333-8333-333333333333");
  assert.ok(next[0]?.assetReference);
  assert.ok(next[2]?.assetReference);
});

test("seedCaptionsFromNarration only fills empty cue lists", () => {
  const scenes = [
    scene({ title: "A", narration: "Hello world", captionCues: [] }),
    scene({
      title: "B",
      narration: "Skip me",
      captionCues: [{ startSeconds: 0, endSeconds: 1, text: "Keep" }],
    }),
  ];
  const next = seedCaptionsFromNarration(scenes);
  assert.equal(next[0]?.captionCues.length, 1);
  assert.equal(next[0]?.captionCues[0]?.text, "Hello world");
  assert.equal(next[1]?.captionCues[0]?.text, "Keep");
});

test("buildMultiTrackTimeline uses finished duration + overlay window from settings", () => {
  const scenes = [
    scene({ title: "A", durationSeconds: 5, transition: "dissolve", assetReference: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }),
    scene({ title: "B", durationSeconds: 5, transition: "dissolve", assetReference: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }),
  ];
  const settings = emptyTimelineSettings();
  settings.overlay = { ...settings.overlay, startSeconds: 1, endSeconds: 4 };
  const timeline = buildMultiTrackTimeline({
    scenes,
    musicAssetId: "33333333-3333-4333-8333-333333333333",
    logoAssetId: "44444444-4444-4444-8444-444444444444",
    timelineSettings: settings,
  });
  assert.ok(timeline.totalSeconds < 10);
  assert.ok(timeline.totalSeconds > 8);
  const overlay = timeline.clips.find((clip) => clip.id === "overlay-logo");
  assert.equal(overlay?.startSeconds, 1);
  assert.equal(overlay?.endSeconds, 4);
  assert.equal(timeline.clips.find((clip) => clip.track === "music")?.endSeconds, timeline.totalSeconds);
});

test("playhead snap + scene index honor finished xfade starts", () => {
  const scenes = [
    scene({ title: "A", durationSeconds: 5, transition: "dissolve" }),
    scene({ title: "B", durationSeconds: 5, transition: "dissolve" }),
  ];
  const snapped = snapPlayheadToNearestSceneStart(scenes, 4.2);
  assert.ok(Number.isFinite(snapped));
  assert.equal(sceneIndexAtPlayhead(scenes, 0.1), 0);
  assert.equal(sceneIndexAtPlayhead(scenes, 9), 1);
});

test("conventional readiness reports honesty while worker unavailable", () => {
  const report = describeConventionalProductionReadiness({
    scenes: [scene({ title: "A", assetReference: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" })],
    hasMusic: true,
    hasLogo: false,
  });
  assert.equal(report.canConventionalExport, true);
  assert.equal(report.missingVisual, 0);
  assert.match(report.honesty, /Owned Wan worker remains unavailable/);
});
