import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  defaultLayerCChecklist,
  evaluateLayerCDecision,
  invalidateReviewForHashChange,
  submitLayerCReview,
  buildLayerCReviewPacket,
} from "../features/video-studio/layer-c-review";
import { buildQcBundleFromProbe, readExportQcBundle, staleReviewAgainstCurrentHash, writeExportQcBundle } from "../features/video-studio/export-qc-store";
import { previewMusicVolumeAtTime, previewOverlayAtTime, previewSceneStarts, finishedTimelineDuration } from "../features/video-studio/preview-parity";
import { planTimelineTransitions } from "../features/video-studio/timeline-transitions";
import { evaluateKeyframeValue, ffmpegOpacityExpression, ffmpegOverlayPositionExpressions, ffmpegVolumeExpression, upsertKeyframe, validateKeyframeList } from "../features/video-studio/keyframes";
import { emptyTimelineSettings, validateTimelineSettings } from "../features/video-studio/timeline-settings";
import { assessOwnedWorkerReadiness, assertOwnedWorkerReadyForProductionJob } from "../features/video-studio/owned-worker-readiness";
import type { ExportProbeRecord } from "../features/video-studio/export-probe";

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

function fakeProbe(sha256: string): ExportProbeRecord {
  return {
    probedAt: new Date().toISOString(),
    filePath: "/tmp/x.mp4",
    sha256,
    fileSizeBytes: 1000,
    width: 704,
    height: 1280,
    durationSeconds: 2,
    fps: 24,
    videoCodec: "h264",
    audioCodec: null,
    hasAudio: false,
    meanFrameDiff: null,
    stillMasqueradeSuspected: null,
    technicalOk: true,
    automatedOnly: true,
    honesty: "test",
    probe: { sha256, width: 704, height: 1280, fps: 24, codec: "h264", durationSeconds: 2 },
    layers: {
      A_technical: {
        videoStreamOk: true,
        audioStreamOk: false,
        resolutionOk: true,
        aspectRatio: "11:20",
        frameRateOk: true,
        durationOk: true,
        hashOk: true,
        integrityOk: true,
      },
      B_av_signals: {
        blackFrameRatio: 0,
        frozenFrameEvents: 0,
        silenceRatio: 0,
        clippingSuspected: null,
        aspectRatio: "11:20",
        audioPresent: false,
        videoPresent: true,
        avStartDeltaMs: null,
        subtitleTimingIssues: [],
        missingMediaRefs: [],
        layer: "B_av_signals",
        honesty: "test",
      },
      C_human: { status: "not_evaluated", notice: "human" },
    },
  };
}

test("Layer C approve requires all required passes + evidence + reviewer", () => {
  const checklist = defaultLayerCChecklist().map((item) => ({ ...item, result: "pass" as const }));
  const ok = evaluateLayerCDecision({
    mediaKind: "owned-wan-t2v",
    checklist,
    evidenceNotes: "Inspected monsoon street motion and lighting carefully.",
    reviewedBy: "Ada Reviewer",
    exportSha256: HASH_A,
    currentExportSha256: HASH_A,
    requestedDecision: "approve",
  });
  assert.equal(ok.decision, "approve");
  assert.equal(ok.qualityVerified, true);

  const incomplete = evaluateLayerCDecision({
    mediaKind: "owned-wan-t2v",
    checklist: defaultLayerCChecklist(),
    evidenceNotes: "short",
    reviewedBy: "Ada",
    exportSha256: HASH_A,
    currentExportSha256: HASH_A,
    requestedDecision: "approve",
  });
  assert.equal(incomplete.decision, "incomplete");
  assert.equal(incomplete.qualityVerified, false);

  const rejected = evaluateLayerCDecision({
    mediaKind: "owned-wan-t2v",
    checklist: checklist.map((item, index) => (index === 0 ? { ...item, result: "fail" as const } : item)),
    evidenceNotes: "Subject not identifiable in this sample.",
    reviewedBy: "Ada Reviewer",
    exportSha256: HASH_A,
    currentExportSha256: HASH_A,
    requestedDecision: "approve",
  });
  assert.equal(rejected.decision, "reject");
  assert.equal(rejected.qualityVerified, false);
});

test("fixture media permanently ineligible; reject decision never verifies", () => {
  const checklist = defaultLayerCChecklist().map((item) => ({ ...item, result: "pass" as const }));
  const fixture = evaluateLayerCDecision({
    mediaKind: "fixture-lavfi",
    checklist,
    evidenceNotes: "Would look fine but fixture blocked forever.",
    reviewedBy: "Ada Reviewer",
    exportSha256: HASH_A,
    currentExportSha256: HASH_A,
    requestedDecision: "approve",
  });
  assert.equal(fixture.qualityVerified, false);
  assert.equal(fixture.decision, "reject");

  const explicitReject = submitLayerCReview({
    sampleId: "wan-a40-care-t2v",
    categoryId: "cinematic-movie",
    mediaKind: "owned-wan-t2v",
    exportSha256: HASH_A,
    currentExportSha256: HASH_A,
    checklist,
    evidenceNotes: "Motion is unnatural; reject despite partial interest.",
    reviewedBy: "Ada Reviewer",
    requestedDecision: "reject",
  });
  assert.equal(explicitReject.decision, "reject");
  assert.equal(explicitReject.qualityVerified, false);
});

test("export hash change invalidates prior Quality Verified", async () => {
  const prev = process.env.LOCAL_MEDIA_ROOT;
  const dir = await mkdtemp(path.join(os.tmpdir(), "uas-qc-"));
  process.env.LOCAL_MEDIA_ROOT = dir;
  try {
    const org = "11111111-1111-4111-8111-111111111111";
    const ws = "22222222-2222-4222-8222-222222222222";
    const checklist = defaultLayerCChecklist().map((item) => ({ ...item, result: "pass" as const }));
    const review = submitLayerCReview({
      sampleId: "wan-a40-care-t2v",
      categoryId: "cinematic-movie",
      mediaKind: "owned-wan-t2v",
      exportSha256: HASH_A,
      currentExportSha256: HASH_A,
      checklist,
      evidenceNotes: "Human inspected T2V sample end to end.",
      reviewedBy: "Ada Reviewer",
      requestedDecision: "approve",
    });
    assert.equal(review.qualityVerified, true);
    await writeExportQcBundle(buildQcBundleFromProbe({
      organizationId: org,
      workspaceId: ws,
      sampleId: "wan-a40-care-t2v",
      probe: fakeProbe(HASH_A),
      layerCReview: review,
    }));
    const loaded = await readExportQcBundle(org, ws, HASH_A);
    assert.equal(loaded?.layerCReview?.qualityVerified, true);
    const stale = staleReviewAgainstCurrentHash(loaded, HASH_B);
    assert.equal(stale.stale, true);
    const invalidated = invalidateReviewForHashChange(review, HASH_B);
    assert.equal(invalidated.qualityVerified, false);
    assert.equal(invalidated.invalidated, true);
    const packet = buildLayerCReviewPacket({
      sampleId: "wan-a40-care-t2v",
      categoryId: "cinematic-movie",
      mediaPath: "x",
      mediaKind: "owned-wan-t2v",
      exportProbe: fakeProbe(HASH_B),
      persistedReview: review,
    });
    assert.equal(packet.qualityVerified, false);
  } finally {
    if (prev === undefined) delete process.env.LOCAL_MEDIA_ROOT;
    else process.env.LOCAL_MEDIA_ROOT = prev;
    await rm(dir, { recursive: true, force: true });
  }
});

test("multi-transition xfade duration aligns video plan and audio mix", () => {
  const scenes = [
    { durationSeconds: 4, transition: "cut" },
    { durationSeconds: 4, transition: "dissolve" },
    { durationSeconds: 4, transition: "wipe-left" },
    { durationSeconds: 4, transition: "fade" },
  ];
  const plan = planTimelineTransitions(scenes);
  assert.equal(plan.usesOverlappingXfade, true);
  assert.equal(plan.scenes[1]!.overlapSeconds > 0, true);
  assert.equal(plan.scenes[2]!.overlapSeconds > 0, true);
  assert.equal(plan.scenes[3]!.overlapSeconds, 0);
  const expected = Number((16 - plan.scenes[1]!.overlapSeconds - plan.scenes[2]!.overlapSeconds).toFixed(3));
  assert.equal(plan.finishedDurationSeconds, expected);
  assert.equal(finishedTimelineDuration(scenes), expected);
  const preview = previewSceneStarts(scenes);
  assert.equal(preview.starts.length, 4);
  assert.equal(preview.starts[0], 0);
  assert.equal(preview.finishedDurationSeconds, expected);
});

test("keyframe preview parity matches FFmpeg expression evaluation helpers", () => {
  let keys = validateKeyframeList([]);
  keys = upsertKeyframe(keys, { id: "o0", timeSeconds: 0, property: "opacity", value: 0.2, easing: "linear", targetId: "overlay-logo" });
  keys = upsertKeyframe(keys, { id: "o1", timeSeconds: 2, property: "opacity", value: 0.8, easing: "linear", targetId: "overlay-logo" });
  keys = upsertKeyframe(keys, { id: "x0", timeSeconds: 0, property: "positionX", value: 0.1, easing: "linear", targetId: "overlay-logo" });
  keys = upsertKeyframe(keys, { id: "x1", timeSeconds: 2, property: "positionX", value: 0.9, easing: "linear", targetId: "overlay-logo" });
  keys = upsertKeyframe(keys, { id: "v0", timeSeconds: 0, property: "volume", value: 0.1, easing: "linear", targetId: "music-0" });
  keys = upsertKeyframe(keys, { id: "v1", timeSeconds: 4, property: "volume", value: 0.5, easing: "linear", targetId: "music-0" });
  assert.equal(evaluateKeyframeValue(keys, { targetId: "overlay-logo", property: "opacity", timeSeconds: 1, fallback: 1 }), 0.5);
  assert.equal(evaluateKeyframeValue(keys, { targetId: "overlay-logo", property: "positionX", timeSeconds: 1, fallback: 0 }), 0.5);
  assert.match(ffmpegOpacityExpression(keys, "overlay-logo", 1), /if\(lt\(t/);
  assert.match(ffmpegOverlayPositionExpressions(keys, "overlay-logo", { positionX: 0.5, positionY: 0.5 }).x, /\(W-w\)\*/);
  assert.match(ffmpegVolumeExpression(keys, "music-0", 0.2), /if\(lt\(t/);
  const settings = validateTimelineSettings({
    ...emptyTimelineSettings(),
    overlay: { startSeconds: 0, endSeconds: 5, position: "bottom-right" },
    keyframes: keys,
    trackVolumes: { video: 1, voiceover: 1, music: 0.2 },
  });
  const overlay = previewOverlayAtTime({ timeSeconds: 1, timelineSettings: settings });
  assert.equal(overlay.opacity, 0.5);
  assert.equal(overlay.positionX, 0.5);
  assert.equal(overlay.visible, true);
  assert.equal(previewMusicVolumeAtTime({ timeSeconds: 2, timelineSettings: settings, fallback: 0.2 }), 0.3);
});

test("owned worker readiness refuses production jobs without URL/approval", () => {
  const missing = assessOwnedWorkerReadiness({
    VIDEO_AI_PROVIDER: "owned",
    VIDEO_AI_PROVIDER_APPROVED: "false",
  });
  assert.equal(missing.readyForProductionJobs, false);
  assert.ok(missing.missing.includes("OWNED_INFERENCE_WORKER_URL"));
  assert.throws(() => assertOwnedWorkerReadyForProductionJob({
    VIDEO_AI_PROVIDER: "owned",
    OWNED_INFERENCE_WORKER_URL: "http://worker.test",
    OWNED_INFERENCE_WORKER_TOKEN: "short",
    VIDEO_AI_PROVIDER_APPROVED: "true",
  }), /refused|token|ready/i);

  const ready = assessOwnedWorkerReadiness({
    VIDEO_AI_PROVIDER: "owned",
    OWNED_INFERENCE_WORKER_URL: "http://owned-worker.test",
    OWNED_INFERENCE_WORKER_TOKEN: "test-token-with-24-chars-min",
    VIDEO_AI_PROVIDER_APPROVED: "true",
  });
  assert.equal(ready.readyForProductionJobs, true);
  assert.equal(ready.paidBootstrap.allowedWithoutConfirmation, false);

  // Auto-discovery: URL+token without VIDEO_AI_PROVIDER still counts as owned path.
  const auto = assessOwnedWorkerReadiness({
    OWNED_INFERENCE_WORKER_URL: "http://owned-worker.test",
    OWNED_INFERENCE_WORKER_TOKEN: "test-token-with-24-chars-min",
    VIDEO_AI_PROVIDER_APPROVED: "true",
  });
  assert.equal(auto.readyForProductionJobs, true);
});
