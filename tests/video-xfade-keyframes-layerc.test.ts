import assert from "node:assert/strict";
import test from "node:test";
import { access, writeFile } from "node:fs/promises";
import path from "node:path";
import { buildAudioMixGraph } from "../features/video-studio/ffmpeg-renderer";
import {
  ffmpegOpacityExpression,
  ffmpegOverlayPositionExpressions,
  overlayCornerToNormalized,
  upsertKeyframe,
  validateKeyframeList,
} from "../features/video-studio/keyframes";
import { planTimelineTransitions, sceneStartSecondsOnFinishedTimeline } from "../features/video-studio/timeline-transitions";
import { probeExportMedia } from "../features/video-studio/export-probe";
import { buildLayerCReviewPacket } from "../features/video-studio/layer-c-review";
import { validateTimelineSettings } from "../features/video-studio/timeline-settings";
import { validateVideoProject } from "../features/video-studio/service";
import { emptyReferencePacks } from "../features/video-studio/reference-packs";
import { getLocalRendererBinaries } from "../features/ai-video/local-renderer";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";

const execFile = promisify(execFileCallback);

function projectWithTransitions(transitions: [string, string]) {
  return validateVideoProject({
    creationMode: "clip-to-video",
    title: "Xfade keyframe test",
    brief: "Shared duration math for xfade + overlay keyframes.",
    researchNotes: "",
    researchClaims: [],
    reelCollection: { sourceAssetId: "", reels: [] },
    durationSeconds: 10,
    purpose: "Training",
    videoType: "Product and project demonstrations",
    visualStyle: "Clean",
    audience: "Operators",
    industry: "Software",
    location: "",
    language: "English",
    aspectRatio: "16:9",
    exportResolution: "FULL_HD",
    script: "NARRATION: Hello",
    scenes: [{
      title: "A",
      durationSeconds: 5,
      narration: "One",
      visualDirection: "UI",
      presenterMode: "none",
      assetReference: "11111111-1111-4111-8111-111111111111",
      voiceoverAssetReference: "",
      sourceAudioEnabled: false,
      sourceAudioVolume: 0.75,
      sourceStartSeconds: 0,
      sourceEndSeconds: null,
      shortClipPolicy: "loop",
      captionCues: [],
      transition: transitions[0],
    }, {
      title: "B",
      durationSeconds: 5,
      narration: "Two",
      visualDirection: "UI",
      presenterMode: "none",
      assetReference: "11111111-1111-4111-8111-111111111111",
      voiceoverAssetReference: "",
      sourceAudioEnabled: false,
      sourceAudioVolume: 0.75,
      sourceStartSeconds: 0,
      sourceEndSeconds: null,
      shortClipPolicy: "loop",
      captionCues: [],
      transition: transitions[1],
    }],
    voiceoverSettings: {
      enabled: false, gender: "female", style: "Clear", language: "English",
      speed: 1, pitch: 0, volume: 1, pronunciation: [],
    },
    presenterSettings: {
      enabled: false,
      description: "",
      productionCategoryId: "cinematic-movie",
      referencePacks: emptyReferencePacks(),
      categoryPanelSettings: {
        campaignObjective: "", targetPlatform: "", hookLine: "", callToAction: "",
        chapterOutline: "", speakerFormat: "", demoStepSummary: "", customRequirements: "",
      },
      timelineSettings: validateTimelineSettings({
        mutedTracks: [],
        trackVolumes: { video: 0.5, voiceover: 1, music: 0.2 },
        overlay: { startSeconds: 0, endSeconds: 3, position: "bottom-right" },
        defaultTransition: "dissolve",
        captionsFollowMute: true,
        zoom: 1,
        keyframes: [
          { id: "o1", timeSeconds: 0, property: "opacity", value: 0.2, easing: "linear", targetId: "overlay-logo" },
          { id: "o2", timeSeconds: 2, property: "opacity", value: 1, easing: "linear", targetId: "overlay-logo" },
          { id: "p1", timeSeconds: 0, property: "positionX", value: 0.1, easing: "linear", targetId: "overlay-logo" },
          { id: "p2", timeSeconds: 3, property: "positionX", value: 0.9, easing: "linear", targetId: "overlay-logo" },
        ],
      }),
      productionKit: { selected: [] },
    },
    subtitleSettings: { enabled: false, language: "English", style: "Clean" },
    musicSettings: { choice: "none", volume: 0.2 },
    brandingSettings: { enabled: true, brandName: "Acme", primaryColor: "#4f46e5", logoReference: "44444444-4444-4444-8444-444444444444" },
  });
}

test("true xfade plan shortens finished duration equally for video and audio", () => {
  const plan = planTimelineTransitions([
    { durationSeconds: 5, transition: "cut" },
    { durationSeconds: 5, transition: "dissolve" },
  ]);
  assert.equal(plan.usesOverlappingXfade, true);
  assert.ok(plan.scenes[1]!.overlapSeconds > 0);
  assert.equal(plan.finishedDurationSeconds, Number((10 - plan.scenes[1]!.overlapSeconds).toFixed(3)));
  const starts = sceneStartSecondsOnFinishedTimeline(
    [{ durationSeconds: 5 }, { durationSeconds: 5 }],
    plan,
  );
  assert.equal(starts[0], 0);
  assert.equal(starts[1], Number((5 - plan.scenes[1]!.overlapSeconds).toFixed(3)));

  const project = projectWithTransitions(["cut", "wipe-left"]);
  const mix = buildAudioMixGraph({
    project,
    sceneVoiceoverInputIndexes: [null, null],
    finishedDurationSeconds: planTimelineTransitions(project.scenes).finishedDurationSeconds,
    sceneStartSeconds: sceneStartSecondsOnFinishedTimeline(project.scenes, planTimelineTransitions(project.scenes)),
  });
  assert.equal(mix.finishedDurationSeconds, planTimelineTransitions(project.scenes).finishedDurationSeconds);
});

test("cut/fade stay duration-preserving (no overlap)", () => {
  const plan = planTimelineTransitions([
    { durationSeconds: 4, transition: "fade" },
    { durationSeconds: 4, transition: "fade" },
  ]);
  assert.equal(plan.usesOverlappingXfade, false);
  assert.equal(plan.finishedDurationSeconds, 8);
});

test("overlay opacity and position keyframe expressions for FFmpeg", () => {
  let keys = validateKeyframeList([]);
  keys = upsertKeyframe(keys, { id: "a", timeSeconds: 0, property: "opacity", value: 0.25, easing: "linear", targetId: "overlay-logo" });
  keys = upsertKeyframe(keys, { id: "b", timeSeconds: 2, property: "opacity", value: 0.75, easing: "linear", targetId: "overlay-logo" });
  const opacity = ffmpegOpacityExpression(keys, "overlay-logo", 1);
  assert.match(opacity, /if\(lt\(t/);
  const corner = overlayCornerToNormalized("top-right");
  keys = upsertKeyframe(keys, { id: "x0", timeSeconds: 0, property: "positionX", value: 0.2, easing: "linear", targetId: "overlay-logo" });
  keys = upsertKeyframe(keys, { id: "x1", timeSeconds: 4, property: "positionX", value: 0.8, easing: "linear", targetId: "overlay-logo" });
  const pos = ffmpegOverlayPositionExpressions(keys, "overlay-logo", corner);
  assert.match(pos.x, /\(W-w\)\*/);
  assert.match(pos.y, /\(H-h\)\*/);
  const project = projectWithTransitions(["cut", "dissolve"]);
  assert.equal(project.presenterSettings.timelineSettings?.keyframes.length, 4);
});

test("owned Wan care samples: Layer A/B probe + Layer C review packet (no invented human scores)", async (context) => {
  const t2v = path.resolve(".local-media/video-acceptance/wan-a40-care-t2v.mp4");
  const i2v = path.resolve(".local-media/video-acceptance/wan-a40-care-i2v.mp4");
  try {
    await access(t2v);
    await access(i2v);
  } catch {
    context.skip("Owned Wan care sample files not present on disk.");
    return;
  }
  const binaries = getLocalRendererBinaries();
  try {
    await execFile(binaries.ffprobe, ["-version"], { timeout: 5000, windowsHide: true });
  } catch {
    context.skip("ffprobe unavailable.");
    return;
  }

  const t2vProbe = await probeExportMedia({
    filePath: t2v,
    requestedDurationSeconds: 2.041667,
    checkpointId: "Wan-AI/Wan2.2-TI2V-5B",
    seed: 42,
    attentionBackend: "torch-sdpa",
    skipMotionHeuristic: false,
    skipAvSignals: false,
    missingMediaRefs: [],
  });
  assert.equal(t2vProbe.technicalOk, true);
  assert.equal(t2vProbe.sha256, "e65b3c13552cd049dd526d6f911d27925490308e8a5357a11285aa5a714aae55");
  assert.equal(t2vProbe.layers.C_human.status, "not_evaluated");

  const t2vPacket = buildLayerCReviewPacket({
    sampleId: "wan-a40-care-t2v",
    categoryId: "cinematic-movie",
    categoryName: "Cinematic / movie",
    mediaPath: t2v,
    mediaKind: "owned-wan-t2v",
    exportProbe: t2vProbe,
    probeExtras: {
      checkpointId: "Wan-AI/Wan2.2-TI2V-5B",
      seed: 42,
      attentionBackend: "torch-sdpa",
      photographicI2vSource: null,
    },
    humanInput: null,
  });
  assert.equal(t2vPacket.qualityVerified, false);
  assert.ok(t2vPacket.humanChecklist.every((item) => item.result === "not_evaluated"));
  assert.match(t2vPacket.honesty, /awaiting complete human review|awaiting human/i);

  const i2vProbe = await probeExportMedia({
    filePath: i2v,
    requestedDurationSeconds: 2.041667,
    checkpointId: "Wan-AI/Wan2.2-TI2V-5B",
    seed: 7,
    attentionBackend: "torch-sdpa",
    photographicI2vSource: true,
    skipMotionHeuristic: true,
    skipAvSignals: true,
    missingMediaRefs: [],
  });
  const i2vPacket = buildLayerCReviewPacket({
    sampleId: "wan-a40-care-i2v",
    categoryId: "product-project-demos",
    mediaPath: i2v,
    mediaKind: "owned-wan-i2v",
    exportProbe: i2vProbe,
    probeExtras: {
      checkpointId: "Wan-AI/Wan2.2-TI2V-5B",
      seed: 7,
      attentionBackend: "torch-sdpa",
      photographicI2vSource: true,
    },
  });
  assert.equal(i2vPacket.qualityVerified, false);
  assert.ok(i2vPacket.scorecard?.gates.some((gate) => gate.id === "Q-TECH" && gate.result === "pass"));

  const outDir = path.resolve(".local-media/video-acceptance");
  await writeFile(path.join(outDir, "wan-layer-c-review-packets.json"), JSON.stringify({
    builtAt: new Date().toISOString(),
    a40SecureStockAtBuild: "CUDA 13.2 Low @ $0.59/hr — no new Pod this pass; reused genuine care-session Wan outputs",
    spend: "No new GPU spend. Lifetime remains prior care session total.",
    packets: [t2vPacket, i2vPacket],
    honesty: "Layer C human gates are awaiting_human. Do not mark QUALITY VERIFIED without visual inspection of these owned Wan samples.",
  }, null, 2), "utf8");
});
