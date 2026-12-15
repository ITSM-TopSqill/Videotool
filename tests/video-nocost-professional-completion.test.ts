import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import {
  buildAudioMixGraph,
} from "../features/video-studio/ffmpeg-renderer";
import {
  applyMixerToTimelineSettings,
  buildMultiTrackTimeline,
  projectPatchFromTimelineSettings,
  setSceneTransition,
  updateSceneCaptionCue,
} from "../features/video-studio/editing";
import { validateTimelineSettings } from "../features/video-studio/timeline-settings";
import { validateVideoProject } from "../features/video-studio/service";
import { evaluateCategoryScorecard } from "../features/video-studio/quality-scorecards";
import { probeExportMedia } from "../features/video-studio/export-probe";
import { runCategoryAcceptanceWorkflow } from "../features/video-studio/category-acceptance";
import {
  buildRecoverableDraft,
  parseRecoverableDraft,
  readDraftFromStorage,
  writeDraftToStorage,
} from "../features/video-studio/draft-recovery";
import {
  classifyAdapterKind,
  describeAdapterContract,
  runProviderCall,
  validateAsrRequest,
  validateAsrResponse,
  validatePresenterRequest,
  validateTtsRequest,
  ProviderTimeoutError,
} from "../features/ai-media/provider-contracts";
import { getLocalRendererBinaries } from "../features/ai-video/local-renderer";
import { emptyReferencePacks } from "../features/video-studio/reference-packs";
import { emptyTimelineSettings } from "../features/video-studio/timeline-settings";

const execFile = promisify(execFileCallback);

function baseProject(overrides: Record<string, unknown> = {}) {
  return {
    creationMode: "clip-to-video",
    title: "NLE mute test",
    brief: "Conventional assembly acceptance for timeline mute and overlay.",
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
      transition: "cut",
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
        mutedTracks: ["music", "caption"],
        trackVolumes: { video: 0.5, voiceover: 0.9, music: 0.2 },
        overlay: { startSeconds: 0, endSeconds: 2, position: "top-right" },
        defaultTransition: "fade",
        captionsFollowMute: true,
      }),
      productionKit: { selected: [] },
    },
    subtitleSettings: { enabled: true, language: "English", style: "Clean" },
    musicSettings: { choice: "asset:33333333-3333-4333-8333-333333333333", volume: 0.2 },
    brandingSettings: { enabled: true, brandName: "Acme", primaryColor: "#4f46e5", logoReference: "44444444-4444-4444-8444-444444444444" },
    ...overrides,
  };
}

test("timeline settings persist through project validation", () => {
  const project = validateVideoProject(baseProject());
  assert.deepEqual(project.presenterSettings.timelineSettings?.mutedTracks, ["music", "caption"]);
  assert.equal(project.presenterSettings.timelineSettings?.overlay.position, "top-right");
});

test("muted music/source tracks are omitted from FFmpeg audio mix graph", () => {
  const project = validateVideoProject(baseProject({
    presenterSettings: {
      ...baseProject().presenterSettings,
      timelineSettings: validateTimelineSettings({
        mutedTracks: ["music", "video"],
        trackVolumes: { video: 0.8, voiceover: 1, music: 0.3 },
        overlay: { startSeconds: 0, endSeconds: 3, position: "bottom-right" },
        defaultTransition: "cut",
        captionsFollowMute: true,
      }),
    },
  }));
  const mix = buildAudioMixGraph({
    project,
    sceneVoiceoverInputIndexes: [2, null],
    sceneSourceAudioInputIndexes: [0, null],
    musicInputIndex: 3,
  });
  assert.equal(mix.hasMusic, false);
  assert.ok(!mix.filter.some((line) => line.includes("[music]")));
  assert.ok(mix.hasVoiceover);
  const patch = projectPatchFromTimelineSettings(project.presenterSettings.timelineSettings!);
  assert.equal(patch.muteMusic, true);
  assert.equal(patch.muteSourceAudio, true);
  assert.equal(patch.muteCaptions, false);
  assert.equal(patch.muteVoiceover, false);
});

test("caption cue and transition edits update scenes", () => {
  const project = validateVideoProject(baseProject());
  const withCue = updateSceneCaptionCue(project.scenes, 0, 0, { text: "Updated caption", endSeconds: 2.5 });
  assert.equal(withCue[0]?.captionCues[0]?.text, "Updated caption");
  const withTransition = setSceneTransition(withCue, 1, "dissolve");
  assert.equal(withTransition[1]?.transition, "dissolve");
});

test("local draft recovery round-trips through storage adapter", () => {
  const memory = new Map<string, string>();
  const storage = {
    setItem(key: string, value: string) { memory.set(key, value); },
    getItem(key: string) { return memory.get(key) ?? null; },
    removeItem(key: string) { memory.delete(key); },
  };
  const draft = buildRecoverableDraft({
    organizationId: "org",
    workspaceId: "ws",
    projectId: null,
    title: "Recover me",
    payload: { scenes: [] },
  });
  writeDraftToStorage(storage, draft);
  const loaded = readDraftFromStorage(storage, "org", "ws", null);
  assert.equal(loaded?.title, "Recover me");
  assert.ok(parseRecoverableDraft(JSON.stringify(draft)));
});

test("provider contracts validate schemas, classify fixture vs production, and timeout", async () => {
  assert.equal(classifyAdapterKind("fixture-asr"), "fixture");
  assert.equal(classifyAdapterKind("openai-whisper-api"), "production");
  const asrReq = validateAsrRequest({ audioPathOrUrl: "/tmp/a.wav", language: "English" });
  assert.equal(asrReq.language, "English");
  const asrRes = validateAsrResponse({ text: "hi", cues: [{ startSeconds: 0, endSeconds: 1, text: "hi" }] });
  assert.equal(asrRes.cues.length, 1);
  const tts = validateTtsRequest({ text: "Hello narration", language: "English", voiceId: "a", speakingStyle: "Clear", speed: 1, pitch: 0 });
  assert.ok(tts.text.startsWith("Hello"));
  assert.throws(() => validatePresenterRequest({ script: "short", likenessConsentGranted: true }), /8 characters/);
  assert.throws(() => validatePresenterRequest({ script: "Long enough presenter script", likenessConsentGranted: false }), /consent/i);
  const contract = describeAdapterContract({
    domain: "tts",
    providerId: "fixture-tts",
    approvalFlag: "SPEECH_PROVIDER_APPROVED",
    environment: { SPEECH_PROVIDER_APPROVED: "false" },
  });
  assert.equal(contract.kind, "fixture");
  assert.equal(contract.approved, false);

  await assert.rejects(
    () => runProviderCall("slow", async (signal) => {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(resolve, 200);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new Error("aborted"));
        });
      });
      return "ok";
    }, { timeoutMs: 30 }),
    (error: unknown) => error instanceof ProviderTimeoutError,
  );
});

test("eight-category acceptance workflow runs planner+routing scaffolds", async () => {
  const report = await runCategoryAcceptanceWorkflow();
  assert.equal(report.activeCategoryCount, 8);
  assert.ok(report.items.every((item) => item.plannerOk));
  assert.ok(report.items.every((item) => item.routingSample.allowed));
  assert.ok(report.items.every((item) => item.overall === "blocked_live" || item.overall === "pass_scaffold"));
  assert.match(report.honesty, /Quality Verified/i);
  assert.ok(!report.items.some((item) => item.scorecardStatus === "quality_verified"));
});

test("export probe + scorecard: technical gates can pass without Quality Verified", async (context) => {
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
    context.skip("FFmpeg/ffprobe unavailable for export probe evidence.");
    return;
  }
  const dir = await mkdtemp(path.join(os.tmpdir(), "uas-probe-"));
  const out = path.join(dir, "sample.mp4");
  try {
    await execFile(binaries.ffmpeg, [
      "-hide_banner", "-y",
      "-f", "lavfi", "-i", "color=c=black:s=640x360:d=1",
      "-f", "lavfi", "-i", "sine=f=440:d=1",
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", out,
    ], { timeout: 30000, windowsHide: true });
    const record = await probeExportMedia({
      filePath: out,
      requestedDurationSeconds: 1,
      skipMotionHeuristic: true,
      checkpointId: undefined,
    });
    assert.equal(record.automatedOnly, true);
    assert.equal(record.technicalOk, true);
    assert.match(record.honesty, /Layer A|technical/i);
    assert.equal(record.layers.C_human.status, "not_evaluated");
    const scorecard = evaluateCategoryScorecard({
      categoryId: "marketing-advertising",
      probe: record.probe,
    });
    // Technical evidence alone must NOT yield Quality Verified (human gates missing).
    assert.notEqual(scorecard.status, "quality_verified");
    assert.ok(scorecard.gates.some((gate) => gate.id === "Q-TECH" && gate.result === "pass"));
    assert.ok(scorecard.gates.some((gate) => gate.id === "Q-SUB" && gate.result === "not_evaluated"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("mixer helper updates muted tracks for UI persistence", () => {
  const next = applyMixerToTimelineSettings(emptyTimelineSettings(), { mutedTracks: ["overlay", "music"] });
  assert.deepEqual(next.mutedTracks, ["overlay", "music"]);
  const timeline = buildMultiTrackTimeline({
    scenes: validateVideoProject(baseProject()).scenes,
    mutedTracks: next.mutedTracks,
    musicAssetId: "33333333-3333-4333-8333-333333333333",
    logoAssetId: "44444444-4444-4444-8444-444444444444",
  });
  assert.ok(timeline.clips.find((clip) => clip.track === "music")?.muted);
});
