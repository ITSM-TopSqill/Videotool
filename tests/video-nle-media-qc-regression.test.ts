import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { buildAudioMixGraph } from "../features/video-studio/ffmpeg-renderer";
import {
  applyMixerToTimelineSettings,
  buildMultiTrackTimeline,
  clampPlayheadSeconds,
  createTimelineSnapshot,
  playheadFromClickRatio,
  projectPatchFromTimelineSettings,
  sceneIndexAtPlayhead,
  setSceneTransition,
  updateSceneCaptionCue,
} from "../features/video-studio/editing";
import {
  canRedoTimeline,
  canUndoTimeline,
  createTimelineHistory,
  pushTimelineHistory,
  redoTimelineHistory,
  undoTimelineHistory,
} from "../features/video-studio/timeline-history";
import {
  evaluateKeyframeValue,
  ffmpegVolumeExpression,
  upsertKeyframe,
  validateKeyframeList,
} from "../features/video-studio/keyframes";
import { emptyTimelineSettings, validateTimelineSettings } from "../features/video-studio/timeline-settings";
import { validateVideoProject } from "../features/video-studio/service";
import { evaluateCategoryScorecard, summarizeScorecardByLayer } from "../features/video-studio/quality-scorecards";
import { probeExportMedia } from "../features/video-studio/export-probe";
import { evaluateSubtitleTiming } from "../features/video-studio/media-qc";
import { runCategoryAcceptanceWorkflow } from "../features/video-studio/category-acceptance";
import { buildCategoryCriteriaMatrix } from "../features/video-studio/category-criteria";
import {
  buildRecoverableDraft,
  readDraftFromStorage,
  writeDraftToStorage,
} from "../features/video-studio/draft-recovery";
import {
  generateWaveformPeaks,
  peakIndexAtSeconds,
  scrubWaveformToSeconds,
  syntheticWaveformPeaks,
  waveformSvgPath,
} from "../features/video-studio/waveform";
import { getLocalRendererBinaries } from "../features/ai-video/local-renderer";
import { emptyReferencePacks } from "../features/video-studio/reference-packs";

const execFile = promisify(execFileCallback);

function baseProject(overrides: Record<string, unknown> = {}) {
  return {
    creationMode: "clip-to-video",
    title: "NLE QC regression",
    brief: "Fixture conventional assembly for NLE + media QC regressions.",
    researchNotes: "",
    researchClaims: [],
    reelCollection: { sourceAssetId: "", reels: [] },
    durationSeconds: 12,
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
      title: "Step 1",
      durationSeconds: 6,
      narration: "Open the app",
      visualDirection: "UI",
      presenterMode: "none",
      assetReference: "11111111-1111-4111-8111-111111111111",
      voiceoverAssetReference: "22222222-2222-4222-8222-222222222222",
      sourceAudioEnabled: true,
      sourceAudioVolume: 0.8,
      sourceStartSeconds: 0,
      sourceEndSeconds: null,
      shortClipPolicy: "loop",
      captionCues: [{ startSeconds: 0, endSeconds: 2, text: "Hello" }],
      transition: "fade",
    }, {
      title: "Step 2",
      durationSeconds: 6,
      narration: "Export",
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
      transition: "wipe-left",
    }],
    voiceoverSettings: {
      enabled: true, gender: "female", style: "Clear", language: "English",
      speed: 1, pitch: 0, volume: 1, pronunciation: [],
    },
    presenterSettings: {
      enabled: false,
      description: "",
      productionCategoryId: "product-project-demos",
      referencePacks: emptyReferencePacks(),
      categoryPanelSettings: {
        campaignObjective: "", targetPlatform: "", hookLine: "", callToAction: "",
        chapterOutline: "", speakerFormat: "", demoStepSummary: "1) Open 2) Export", customRequirements: "",
      },
      timelineSettings: validateTimelineSettings({
        mutedTracks: [],
        trackVolumes: { video: 0.5, voiceover: 0.9, music: 0.25 },
        overlay: { startSeconds: 0.5, endSeconds: 2.5, position: "top-right" },
        defaultTransition: "dissolve",
        captionsFollowMute: true,
        zoom: 2,
        keyframes: [
          { id: "k1", timeSeconds: 0, property: "volume", value: 0.1, easing: "linear", targetId: "music-0" },
          { id: "k2", timeSeconds: 6, property: "volume", value: 0.4, easing: "linear", targetId: "music-0" },
        ],
      }),
      productionKit: { selected: [] },
    },
    subtitleSettings: { enabled: true, language: "English", style: "Clean" },
    musicSettings: { choice: "asset:33333333-3333-4333-8333-333333333333", volume: 0.25 },
    brandingSettings: { enabled: true, brandName: "Acme", primaryColor: "#4f46e5", logoReference: "44444444-4444-4444-8444-444444444444" },
    ...overrides,
  };
}

test("timeline editing persistence: zoom, overlay, keyframes, transitions", () => {
  const project = validateVideoProject(baseProject());
  assert.equal(project.presenterSettings.timelineSettings?.zoom, 2);
  assert.equal(project.presenterSettings.timelineSettings?.overlay.position, "top-right");
  assert.equal(project.presenterSettings.timelineSettings?.keyframes.length, 2);
  const next = setSceneTransition(project.scenes, 1, "dissolve");
  assert.equal(next[1]?.transition, "dissolve");
  const wiped = setSceneTransition(next, 1, "wipe-right");
  assert.equal(wiped[1]?.transition, "wipe-right");
});

test("audio mixing + music keyframe volume expression shared by preview/render", () => {
  const project = validateVideoProject(baseProject());
  const mix = buildAudioMixGraph({
    project,
    sceneVoiceoverInputIndexes: [2, null],
    sceneSourceAudioInputIndexes: [0, null],
    musicInputIndex: 3,
  });
  assert.equal(mix.hasMusic, true);
  assert.ok(mix.filter.some((line) => line.includes("eval=frame")));
  const keys = project.presenterSettings.timelineSettings!.keyframes;
  assert.equal(evaluateKeyframeValue(keys, { targetId: "music-0", property: "volume", timeSeconds: 3, fallback: 0.25 }), 0.25);
  const expr = ffmpegVolumeExpression(keys, "music-0", 0.25);
  assert.match(expr, /if\(lt\(t/);
  const patch = projectPatchFromTimelineSettings(project.presenterSettings.timelineSettings!);
  assert.equal(patch.overlay.startSeconds, 0.5);
  assert.equal(patch.overlay.endSeconds, 2.5);
});

test("overlay timing + caption editing + playhead seek helpers", () => {
  const project = validateVideoProject(baseProject());
  const withCue = updateSceneCaptionCue(project.scenes, 0, 0, { text: "Updated", endSeconds: 2.5 });
  assert.equal(withCue[0]?.captionCues[0]?.text, "Updated");
  assert.equal(clampPlayheadSeconds(99, 12), 12);
  assert.equal(playheadFromClickRatio(0.5, 12), 6);
  assert.equal(sceneIndexAtPlayhead(project.scenes, 7), 1);
  const timeline = buildMultiTrackTimeline({
    scenes: project.scenes,
    musicAssetId: "33333333-3333-4333-8333-333333333333",
    logoAssetId: "44444444-4444-4444-8444-444444444444",
    mutedTracks: [],
  });
  assert.ok(timeline.clips.some((clip) => clip.track === "overlay"));
});

test("undo/redo timeline history stack", () => {
  const project = validateVideoProject(baseProject());
  let history = createTimelineHistory(project.scenes, project.presenterSettings.timelineSettings!);
  const afterTransition = createTimelineSnapshot(
    setSceneTransition(project.scenes, 0, "wipe-left"),
    project.presenterSettings.timelineSettings!,
  );
  history = pushTimelineHistory(history, afterTransition);
  assert.equal(canUndoTimeline(history), true);
  assert.equal(history.present.scenes[0]?.transition, "wipe-left");
  history = undoTimelineHistory(history);
  assert.equal(history.present.scenes[0]?.transition, "fade");
  assert.equal(canRedoTimeline(history), true);
  history = redoTimelineHistory(history);
  assert.equal(history.present.scenes[0]?.transition, "wipe-left");
});

test("draft recovery + mixer mute persistence", () => {
  const memory = new Map<string, string>();
  const storage = {
    setItem(key: string, value: string) { memory.set(key, value); },
    getItem(key: string) { return memory.get(key) ?? null; },
    removeItem(key: string) { memory.delete(key); },
  };
  const draft = buildRecoverableDraft({
    organizationId: "org",
    workspaceId: "ws",
    projectId: "proj",
    title: "Autosave draft",
    payload: validateVideoProject(baseProject()),
  });
  writeDraftToStorage(storage, draft);
  const loaded = readDraftFromStorage(storage, "org", "ws", "proj");
  assert.equal(loaded?.title, "Autosave draft");
  const muted = applyMixerToTimelineSettings(emptyTimelineSettings(), { mutedTracks: ["music", "caption"] });
  assert.deepEqual(muted.mutedTracks, ["music", "caption"]);
});

test("waveform scrub helpers + synthetic honesty label", () => {
  const peaks = syntheticWaveformPeaks({ durationSeconds: 10, buckets: 20, seed: 3 });
  assert.equal(peaks.source, "fixture-synthetic");
  assert.match(peaks.honesty, /not measured|Synthetic/i);
  assert.equal(scrubWaveformToSeconds(peaks, 0.5), 5);
  assert.equal(peakIndexAtSeconds(peaks, 5), 10);
  assert.ok(waveformSvgPath(peaks.peaks, 100, 40).includes("M"));
});

test("keyframe upsert + interpolation bounds", () => {
  let keys = validateKeyframeList([]);
  keys = upsertKeyframe(keys, { id: "a", timeSeconds: 0, property: "opacity", value: 0.2, easing: "linear", targetId: "overlay-logo" });
  keys = upsertKeyframe(keys, { id: "b", timeSeconds: 4, property: "opacity", value: 0.8, easing: "linear", targetId: "overlay-logo" });
  assert.equal(evaluateKeyframeValue(keys, { targetId: "overlay-logo", property: "opacity", timeSeconds: 2, fallback: 1 }), 0.5);
});

test("subtitle timing + eight-category criteria matrix", async () => {
  const issues = evaluateSubtitleTiming({
    cues: [
      { startSeconds: 0, endSeconds: 1, text: "a" },
      { startSeconds: 0.5, endSeconds: 2, text: "overlap" },
    ],
    mediaDurationSeconds: 10,
  });
  assert.ok(issues.some((issue) => /overlap/i.test(issue)));
  const matrix = buildCategoryCriteriaMatrix();
  assert.equal(matrix.items.length, 8);
  assert.ok(matrix.items.every((item) => item.counts.automated > 0 && item.counts.human_reviewed > 0));
  const report = await runCategoryAcceptanceWorkflow();
  assert.equal(report.activeCategoryCount, 8);
  assert.ok(report.items.every((item) => item.criteria.length > 0));
  assert.ok(!report.items.some((item) => item.scorecardStatus === "quality_verified"));
});

test("export probe layers A/B/C + scorecard never Quality Verified from tech alone", async (context) => {
  const binaries = getLocalRendererBinaries();
  let ffmpegOk = false;
  try {
    await execFile(binaries.ffmpeg, ["-version"], { timeout: 5000, windowsHide: true });
    await execFile(binaries.ffprobe, ["-version"], { timeout: 5000, windowsHide: true });
    ffmpegOk = true;
  } catch {
    ffmpegOk = false;
  }
  if (!ffmpegOk) {
    context.skip("FFmpeg/ffprobe unavailable for NLE QC evidence.");
    return;
  }
  const dir = await mkdtemp(path.join(os.tmpdir(), "uas-nle-qc-"));
  const out = path.join(dir, "fixture-sine-color.mp4");
  const wav = path.join(dir, "tone.wav");
  try {
    // Honest fixture media: synthetic lavfi color + sine — not production AI output.
    await execFile(binaries.ffmpeg, [
      "-hide_banner", "-y",
      "-f", "lavfi", "-i", "color=c=blue:s=640x360:d=1.2",
      "-f", "lavfi", "-i", "sine=f=880:d=1.2",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", out,
    ], { timeout: 30000, windowsHide: true });
    await execFile(binaries.ffmpeg, [
      "-hide_banner", "-y",
      "-f", "lavfi", "-i", "sine=f=440:d=1",
      wav,
    ], { timeout: 15000, windowsHide: true });

    const waveform = await generateWaveformPeaks({ filePath: wav, buckets: 32, assetId: "fixture-tone" });
    assert.equal(waveform.source, "ffmpeg-pcm");
    assert.match(waveform.honesty, /measured from decoded PCM/i);

    const record = await probeExportMedia({
      filePath: out,
      requestedDurationSeconds: 1.2,
      skipMotionHeuristic: false,
      skipAvSignals: false,
      captionCues: [{ startSeconds: 0, endSeconds: 0.5, text: "ok" }],
      missingMediaRefs: [],
      expectAudio: true,
    });
    assert.equal(record.layers.A_technical.integrityOk, true);
    assert.equal(record.layers.A_technical.hashOk, true);
    assert.equal(record.layers.C_human.status, "not_evaluated");
    assert.equal(record.layers.B_av_signals.layer, "B_av_signals");
    assert.ok(record.sha256.length === 64);
    assert.match(record.honesty, /Layer A/i);

    const scorecard = evaluateCategoryScorecard({
      categoryId: "product-project-demos",
      probe: { ...record.probe, missingMediaRefs: [] },
    });
    assert.notEqual(scorecard.status, "quality_verified");
    const layers = summarizeScorecardByLayer(scorecard.gates);
    assert.ok(layers.some((row) => row.layer === "A_technical" && row.pass >= 1));
    assert.ok(layers.some((row) => row.layer === "C_human" && row.notEvaluated >= 1));

    await writeFile(path.join(dir, "probe-evidence.json"), JSON.stringify({
      honesty: "FIXTURE MEDIA — lavfi blue + sine. Not AI-generated. Not Quality Verified.",
      sha256: record.sha256,
      layers: record.layers,
      scorecardStatus: scorecard.status,
    }, null, 2));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
