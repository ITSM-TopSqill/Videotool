import assert from "node:assert/strict";
import test from "node:test";
import {
  buildMultiTrackTimeline,
  rippleDeleteVideoScene,
  reorderVideoScene,
  toggleTimelineTrackMute,
  trimVideoScene,
} from "../features/video-studio/editing";
import { evaluateCategoryScorecard, listActiveCategoryScorecardTemplates } from "../features/video-studio/quality-scorecards";
import { discoverTranscriptionProvider } from "../features/ai-asr/registry";
import { discoverDiarizationProvider } from "../features/ai-asr/diarization";
import { discoverSpeechProvider } from "../features/ai-speech/registry";
import { assertPresenterJobAllowed, discoverPresenterProvider } from "../features/ai-presenter/registry";

function scene(partial: Partial<{ title: string; durationSeconds: number; assetReference: string }> = {}) {
  return {
    title: partial.title || "Scene",
    durationSeconds: partial.durationSeconds ?? 10,
    narration: "",
    visualDirection: "",
    presenterMode: "none",
    assetReference: partial.assetReference || "11111111-1111-4111-8111-111111111111",
    voiceoverAssetReference: "",
    sourceAudioEnabled: false,
    sourceAudioVolume: 0.75,
    sourceStartSeconds: 0,
    sourceEndSeconds: null as number | null,
    shortClipPolicy: "loop" as const,
    captionCues: [{ startSeconds: 0, endSeconds: 2, text: "Hi" }],
    transition: "cut",
  };
}

test("NLE ripple delete, trim, reorder, and track mute", () => {
  const scenes = [scene({ title: "A", durationSeconds: 8 }), scene({ title: "B", durationSeconds: 6 }), scene({ title: "C", durationSeconds: 4 })];
  const trimmed = trimVideoScene(scenes, 0, { sourceStartSeconds: 1, sourceEndSeconds: 5 });
  assert.equal(trimmed[0]?.durationSeconds, 4);
  assert.equal(trimmed[0]?.sourceStartSeconds, 1);
  const reordered = reorderVideoScene(trimmed, 0, 2);
  assert.equal(reordered[2]?.title, "A");
  const rippled = rippleDeleteVideoScene(reordered, 1);
  assert.equal(rippled.length, 2);
  const timeline = buildMultiTrackTimeline({ scenes: rippled, musicAssetId: "22222222-2222-4222-8222-222222222222" });
  assert.equal(timeline.editable, true);
  const muted = toggleTimelineTrackMute(timeline, "music");
  assert.ok(muted.mutedTracks.includes("music"));
  assert.ok(muted.clips.find((clip) => clip.track === "music")?.muted);
});

test("quality scorecard stays incomplete without probe evidence", () => {
  const incomplete = evaluateCategoryScorecard({
    categoryId: "marketing-advertising",
    categoryName: "Marketing and Advertising",
    probe: {},
  });
  assert.equal(incomplete.status, "implemented_unverified");
  assert.ok(incomplete.requiredPassed < incomplete.requiredTotal);
  assert.equal(listActiveCategoryScorecardTemplates().length, 8);
});

test("quality scorecard can reach quality_verified with full evidence", () => {
  const scorecard = evaluateCategoryScorecard({
    categoryId: "marketing-advertising",
    probe: {
      subjectIdentifiable: true,
      meaningfulMotion: true,
      cameraNatural: true,
      temporalStable: true,
      lightingCoherent: true,
      stillMasqueradeSuspected: false,
      durationSeconds: 5,
      requestedDurationSeconds: 5,
      width: 704,
      height: 1280,
      fps: 24,
      codec: "h264",
      sha256: "abc123def456",
      checkpointId: "Wan2.2-TI2V-5B",
      seed: 42,
      attentionBackend: "sdpa",
      photographicI2vSource: null,
      hookInFirstSeconds: true,
      ctaReadable: true,
      brandSafe: true,
    },
  });
  assert.equal(scorecard.status, "quality_verified");
  assert.equal(scorecard.requiredPassed, scorecard.requiredTotal);
});

test("fixture ASR/TTS/diarization/presenter require approval flags", async () => {
  const asr = discoverTranscriptionProvider({ ASR_PROVIDER: "fixture" });
  assert.ok(asr);
  await assert.rejects(() => asr!.transcribe({ audioPathOrUrl: "/tmp/a.wav" }), /APPROVED/);
  const asrOk = discoverTranscriptionProvider({ ASR_PROVIDER: "fixture", ASR_PROVIDER_APPROVED: "true" });
  const transcript = await asrOk!.transcribe({ audioPathOrUrl: "/tmp/a.wav" });
  assert.ok(transcript.cues.length >= 2);

  const diar = discoverDiarizationProvider({ DIARIZATION_PROVIDER: "fixture", ASR_PROVIDER_APPROVED: "true" });
  const segments = await diar!.diarize({ audioPathOrUrl: "/tmp/a.wav", cues: transcript.cues });
  assert.ok(segments.segments.some((item) => item.speakerId === "spk-a"));

  const tts = discoverSpeechProvider({ SPEECH_PROVIDER: "fixture", SPEECH_PROVIDER_APPROVED: "true" });
  const audio = await tts!.synthesize({ text: "Hello from fixture TTS for product demo narration.", voiceId: "fixture-female", language: "English" });
  assert.equal(audio.mimeType, "audio/wav");
  assert.ok(audio.bytes.byteLength > 44);

  assert.throws(() => assertPresenterJobAllowed({ likenessConsentGranted: false, environment: { PRESENTER_PROVIDER_APPROVED: "true" } }), /consent/i);
  assert.throws(() => assertPresenterJobAllowed({ likenessConsentGranted: true, environment: { PRESENTER_PROVIDER_APPROVED: "false" } }), /APPROVED/);
  const presenter = discoverPresenterProvider({ PRESENTER_PROVIDER: "fixture", PRESENTER_PROVIDER_APPROVED: "true" });
  const job = await presenter!.submit({ script: "Executive message for training." });
  assert.match(job.providerJobId, /^fixture-presenter-/);
});
