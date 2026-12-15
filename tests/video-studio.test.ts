import assert from "node:assert/strict";
import { test } from "node:test";
import { execFile as execFileCallback } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { resolveVideoGenerationProviderStatus, resolveVideoProviderStatus } from "../features/ai-video/providers";
import { imageProviderStatus, researchProviderStatus, speechProviderStatus } from "../features/ai-media/status";
import { validateVideoProject } from "../features/video-studio/service";
import { detectVideoAssetMime, MAX_VIDEO_ASSET_BYTES } from "../features/video-studio/media-assets";
import { clearLocalRendererStatusCache, getLocalRendererBinaries, getLocalVideoFontFile, resolveLocalRendererCapabilityLimits, resolveLocalRendererStatus } from "../features/ai-video/local-renderer";
import { getVideoModeCapabilities, VIDEO_CREATION_MODES } from "../features/ai-video/modes";
import { getBrandOverlayTextColor, getRenderDimensions } from "../features/video-studio/ffmpeg-renderer";
import { buildAudioMixGraph, renderVideoProjectWithFfmpeg } from "../features/video-studio/ffmpeg-renderer";
import { duplicateVideoScene, getVideoTimeline, moveVideoScene, removeVideoScene } from "../features/video-studio/scenes";
import { buildScenesFromHighlightRanges } from "../features/video-studio/long-video-highlights";
import {
  buildReelCollectionFromHighlights,
  deleteReel,
  projectSnapshotForReel,
  reorderReelCollection,
  summarizeReelPackProgress,
  updateReel,
} from "../features/video-studio/reel-packaging";
import { extractPptxSlideImages } from "../features/assets/office-archive-validation";
import { deflateRawSync } from "node:zlib";
const execFile = promisify(execFileCallback);

const validInput = {
  title: "Universal launch story",
  brief: "Explain the product using only verified information.",
  durationSeconds: 30,
  purpose: "Brand awareness",
  videoType: "Short-form social video",
  visualStyle: "Documentary",
  audience: "Growing organizations",
  industry: "Custom Industry: community energy",
  location: "Pune, India",
  language: "Hinglish",
  aspectRatio: "9:16",
  exportResolution: "4K",
  script: "",
  scenes: [{ title: "Opening", durationSeconds: 10, narration: "", visualDirection: "Show an abstract opening graphic.", presenterMode: "none", assetReference: "", transition: "cut" }],
  voiceoverSettings: { enabled: true, gender: "female", style: "Warm", language: "Hinglish", speed: 1, pitch: 0, pronunciation: [{ term: "UAS", pronunciation: "you ay ess" }] },
  presenterSettings: { enabled: false, description: "" },
  subtitleSettings: { enabled: true, language: "Hinglish", style: "Clean" },
  musicSettings: { choice: "none", volume: 0.2 },
  brandingSettings: { enabled: true, brandName: "Universal Studio", primaryColor: "#4f46e5", logoReference: "" },
};

test("video brief accepts universal industries, configurable voice settings, and target export preferences", () => {
  const result = validateVideoProject(validInput);
  assert.equal(result.creationMode, "text-to-video", "older project payloads default to the original video brief mode");
  assert.equal(result.industry, "Custom Industry: community energy");
  assert.equal(result.language, "Hinglish");
  assert.equal(result.exportResolution, "4K", "4K is saved as a requested target, not a provider capability claim");
  assert.equal(result.voiceoverSettings.pronunciation[0]?.term, "UAS");
  assert.equal(result.voiceoverSettings.volume, 1, "older project payloads receive a safe recorded-voice default");
  assert.equal(result.scenes[0]?.voiceoverAssetReference, "", "older scenes remain compatible without a recorded voice asset");
  assert.equal(result.scenes[0]?.sourceAudioEnabled, false, "older projects do not unexpectedly start including clip audio");
  assert.equal(result.scenes[0]?.sourceAudioVolume, 0.75);
  assert.equal(result.scenes[0]?.sourceStartSeconds, 0, "older scenes start at the beginning of their source clip");
  assert.equal(result.scenes[0]?.sourceEndSeconds, null, "older scenes keep an open clip end");
  assert.equal(result.scenes[0]?.shortClipPolicy, "loop");
  assert.deepEqual(result.scenes[0]?.captionCues, []);
  assert.equal(result.researchNotes, "", "older video projects receive empty manual research notes");
  assert.deepEqual(result.researchClaims, []);
  assert.deepEqual(result.reelCollection, { sourceAssetId: "", reels: [] });
});

test("all cumulative video creation modes remain listed with AI generation explicitly unavailable", () => {
  const unavailable = getVideoModeCapabilities(false);
  const availableAssembly = getVideoModeCapabilities(true);
  assert.equal(VIDEO_CREATION_MODES.length, 9);
  assert.deepEqual(unavailable.map((mode) => mode.name), [
    "Text-to-Video", "Image-to-Video", "Video-to-Video", "Clip-to-Video",
    "Existing video enhancement and transformation", "Long-video-to-short-reels repurposing",
    "Presentation-to-Video", "Product-image-to-Marketing-Video", "Image Sequence-to-Video",
  ]);
  assert.ok(unavailable.every((mode) => !mode.aiAvailable));
  assert.ok(unavailable.every((mode) => mode.localStatus !== "Available as conventional media assembly"));
  assert.equal(availableAssembly[3]?.localStatus, "Available as conventional media assembly");
  assert.equal(availableAssembly[5]?.localStatus, "Available as conventional media assembly", "manual highlight repurposing is conventional once ranges exist");
  assert.equal(availableAssembly[6]?.localStatus, "Available as conventional media assembly", "presentation import assembles slide stills conventionally");
  assert.equal(validateVideoProject({ ...validInput, creationMode: "image-sequence-to-video" }).creationMode, "image-sequence-to-video");
  assert.throws(() => validateVideoProject({ ...validInput, creationMode: "made-up-mode" }), /supported video creation mode/i);
});

test("recorded voice clips are trimmed to their scene, delayed to scene order, and mixed with optional music", () => {
  const project = validateVideoProject({ ...validInput, durationSeconds: 10, musicSettings: { choice: "asset:music", volume: 0.2 }, scenes: [
    { ...validInput.scenes[0], durationSeconds: 5, voiceoverAssetReference: "voice-one" },
    { ...validInput.scenes[0], title: "Second", durationSeconds: 5, voiceoverAssetReference: "" },
  ] });
  const graph = buildAudioMixGraph({ project, sceneVoiceoverInputIndexes: [3, null], musicInputIndex: 4 });
  assert.equal(graph.outputLabel, "aout");
  assert.equal(graph.hasVoiceover, true);
  assert.equal(graph.hasMusic, true);
  assert.ok(graph.filter.some((filter) => filter.includes("[3:a]atrim=duration=5") && filter.includes("adelay=0:all=1")));
  assert.ok(graph.filter.some((filter) => filter.includes("[4:a]") && filter.includes("volume=0.2")));
  assert.ok(graph.filter.some((filter) => filter.includes("amix=inputs=2") && filter.includes("atrim=duration=10")));
  assert.throws(() => buildAudioMixGraph({ project, sceneVoiceoverInputIndexes: [3] }), /match the saved scene order/);
  const noVoice = buildAudioMixGraph({ project: { ...project, voiceoverSettings: { ...project.voiceoverSettings, enabled: false } }, sceneVoiceoverInputIndexes: [3, null] });
  assert.equal(noVoice.outputLabel, null, "saved recordings are silent when the user disables recorded voiceover");

  const sourceAudioProject = validateVideoProject({ ...validInput, scenes: [
    { ...validInput.scenes[0], durationSeconds: 5, sourceAudioEnabled: true, sourceAudioVolume: 0.35 },
    { ...validInput.scenes[0], durationSeconds: 5, sourceAudioEnabled: false },
  ] });
  const sourceAudioGraph = buildAudioMixGraph({ project: sourceAudioProject, sceneVoiceoverInputIndexes: [null, null], sceneSourceAudioInputIndexes: [0, null] });
  assert.equal(sourceAudioGraph.outputLabel, "source0");
  assert.ok(sourceAudioGraph.filter.some((filter) => filter.includes("[0:a]atrim=duration=5") && filter.includes("volume=0.35") && filter.includes("adelay=0:all=1")));
  assert.throws(() => buildAudioMixGraph({ project: sourceAudioProject, sceneVoiceoverInputIndexes: [null, null], sceneSourceAudioInputIndexes: [0] }), /match the saved scene order/);
});

test("video duration and scene timing are bounded", () => {
  assert.equal(validateVideoProject({ ...validInput, durationSeconds: 1800, scenes: [{ ...validInput.scenes[0], durationSeconds: 1800 }] }).durationSeconds, 1800);
  assert.throws(() => validateVideoProject({ ...validInput, durationSeconds: 9 }), /between 10 and 1800/);
  assert.throws(() => validateVideoProject({ ...validInput, durationSeconds: 30, scenes: [{ ...validInput.scenes[0], durationSeconds: 31 }] }), /Scene durations cannot exceed/);
  assert.equal(validateVideoProject({ ...validInput, scenes: [{ ...validInput.scenes[0], sourceStartSeconds: 2.5 }] }).scenes[0]?.sourceStartSeconds, 2.5);
  assert.throws(() => validateVideoProject({ ...validInput, scenes: [{ ...validInput.scenes[0], sourceStartSeconds: 1800 }] }), /clip start must be between/);
});

test("scene timeline supports reorder, duplication, deletion, and duration feedback without mutating the saved source", () => {
  const scenes = validateVideoProject({ ...validInput, durationSeconds: 20, scenes: [
    { ...validInput.scenes[0], title: "Opening", durationSeconds: 5 },
    { ...validInput.scenes[0], title: "Close", durationSeconds: 7 },
  ] }).scenes;
  const moved = moveVideoScene(scenes, 1, -1);
  assert.deepEqual(moved.map((scene) => scene.title), ["Close", "Opening"]);
  assert.deepEqual(scenes.map((scene) => scene.title), ["Opening", "Close"], "editing operations leave the prior input array intact");
  assert.equal(moveVideoScene(scenes, 0, -1), scenes, "moving past the first scene is a no-op");
  const duplicated = duplicateVideoScene(scenes, 0);
  assert.deepEqual(duplicated.map((scene) => scene.title), ["Opening", "Opening (copy)", "Close"]);
  assert.equal(duplicated[1]?.durationSeconds, scenes[0]?.durationSeconds);
  const longTitleCopy = duplicateVideoScene([{ ...scenes[0]!, title: "T".repeat(120) }], 0);
  assert.equal(longTitleCopy[1]?.title.length, 120, "duplicating a title never exceeds the API's 120-character limit");
  assert.deepEqual(removeVideoScene(duplicated, 1).map((scene) => scene.title), ["Opening", "Close"]);
  assert.throws(() => removeVideoScene(scenes.slice(0, 1), 0), /at least one scene/i);
  const timeline = getVideoTimeline(scenes, 20);
  assert.deepEqual(timeline, { plannedSeconds: 12, targetDurationSeconds: 20, remainingSeconds: 8, overrunSeconds: 0 });
});

test("video provider reports unavailable without claiming fake rendering capabilities", () => {
  const status = resolveVideoProviderStatus({ NODE_ENV: "test" });
  assert.equal(status.configured, false);
  assert.equal(status.capabilities, null);
  assert.match(status.message, /No video renderer is configured/);
});

test("AI video provider capability detection stays independent from the local renderer", () => {
  const status = resolveVideoGenerationProviderStatus(null);
  assert.equal(status.configured, false);
  assert.equal(status.capabilities, null);
  assert.match(status.message, /FFmpeg assembly does not generate or transform scenes with AI/);
});

test("image and speech provider registry reports unavailable until real adapters are configured", () => {
  assert.equal(imageProviderStatus().configured, false);
  assert.equal(speechProviderStatus().configured, false);
  assert.match(speechProviderStatus().message, /audio is not synthesized/);
});

test("local renderer only reports available after FFmpeg, ffprobe, and an H.264 encoder are verified", async () => {
  const status = await resolveLocalRendererStatus({ ...process.env, FFMPEG_PATH: "C:\\missing-uai-test\\ffmpeg.exe", FFPROBE_PATH: "C:\\missing-uai-test\\ffprobe.exe" }, true);
  assert.equal(status.configured, false);
  assert.equal(status.capabilities, null);
  assert.match(status.message, /Local video rendering is unavailable/);
  assert.doesNotMatch(status.message, /missing-uai-test/);
});

test("the pinned project-local FFmpeg setup is discovered without changing PATH when present", async (context) => {
  clearLocalRendererStatusCache();
  const binaries = getLocalRendererBinaries(process.env, process.cwd());
  if (!existsSync(binaries.ffmpeg) || !existsSync(binaries.ffprobe)) {
    context.skip("No project-local FFmpeg setup exists; normal PATH discovery remains available.");
    return;
  }
  const status = await resolveLocalRendererStatus(process.env, true);
  assert.equal(status.configured, true);
  assert.equal(status.providerId, "local-ffmpeg");
  assert.deepEqual(status.capabilities?.resolutions, ["HD", "FULL_HD"]);
  assert.match(status.message, /assembles supplied media only/i);
});

test("media uploads accept supported file signatures and enforce the size boundary", () => {
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/gZ8AAAAASUVORK5CYII=", "base64");
  assert.equal(detectVideoAssetMime(png), "image/png");
  assert.equal(detectVideoAssetMime(Buffer.from("not a media file")), null);
  // ISO BMFF: size(4) + 'ftyp' + major brand — M4A must not be misclassified as video/mp4.
  const m4aHeader = Buffer.alloc(12);
  m4aHeader.writeUInt32BE(0, 0);
  m4aHeader.write("ftyp", 4);
  m4aHeader.write("M4A ", 8);
  assert.equal(detectVideoAssetMime(m4aHeader), "audio/mp4");
  const mp4Header = Buffer.from(m4aHeader);
  mp4Header.write("isom", 8);
  assert.equal(detectVideoAssetMime(mp4Header), "video/mp4");
  assert.equal(MAX_VIDEO_ASSET_BYTES, 104857600);
});

test("local render dimension mapping preserves all supported aspect ratios", () => {
  assert.deepEqual(getRenderDimensions("9:16", "HD"), { width: 720, height: 1280 });
  assert.deepEqual(getRenderDimensions("16:9", "FULL_HD"), { width: 1920, height: 1080 });
  assert.deepEqual(getRenderDimensions("4:5", "4K"), { width: 3072, height: 3840 });
  assert.throws(() => getRenderDimensions("2:1", "HD"), /not supported/);
});

test("brand overlay chooses readable text for both dark and light brand colors", () => {
  assert.equal(getBrandOverlayTextColor("#4f46e5"), "white");
  assert.equal(getBrandOverlayTextColor("#f5df52"), "black");
  assert.equal(getBrandOverlayTextColor("invalid"), "white");
});

test("video text uses an explicit font when configured and a local sans font when available", (context) => {
  const font = getLocalVideoFontFile(process.env);
  if (!font) { context.skip("No supported local font file is installed; FFmpeg uses its platform fallback."); return; }
  assert.equal(existsSync(font), true);
});

test("local FFmpeg integration renders and probes an actual two-scene MP4 when installed", async (context) => {
  clearLocalRendererStatusCache();
  const status = await resolveLocalRendererStatus();
  if (!status.configured) { context.skip("FFmpeg/ffprobe are not installed; the actual-file render check is deferred."); return; }
  const directory = await mkdtemp(path.join(os.tmpdir(), "uas-ffmpeg-test-"));
  try {
    const binaries = getLocalRendererBinaries();
    const red = path.join(directory, "scene-one.ppm");
    const blue = path.join(directory, "scene-two.ppm");
    const ppm = (r: number, g: number, b: number) => Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.from(Array.from({ length: 64 * 64 }, () => [r, g, b]).flat())]);
    await writeFile(red, ppm(220, 30, 30));
    await writeFile(blue, ppm(30, 30, 220));
    const voice = path.join(directory, "voice.wav");
    await execFile(binaries.ffmpeg, ["-hide_banner", "-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-c:a", "pcm_s16le", "-y", voice], { timeout: 15000, windowsHide: true });
    const redClip = path.join(directory, "scene-one-with-audio.mp4");
    await execFile(binaries.ffmpeg, ["-hide_banner", "-f", "lavfi", "-i", "color=c=red:s=64x64:r=30:d=2", "-f", "lavfi", "-i", "color=c=green:s=64x64:r=30:d=3", "-f", "lavfi", "-i", "sine=frequency=880:duration=5", "-filter_complex", "[0:v][1:v]concat=n=2:v=1:a=0[video]", "-map", "[video]", "-map", "2:a:0", "-t", "5", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "64k", "-y", redClip], { timeout: 20000, windowsHide: true });
    const project = validateVideoProject({ ...validInput, durationSeconds: 10, exportResolution: "HD", subtitleSettings: { enabled: true, language: "English", style: "Clean" }, musicSettings: { choice: "none", volume: 0.12 }, scenes: [
      { ...validInput.scenes[0], title: "Scene one", durationSeconds: 3, narration: "First scene caption.", transition: "cut", voiceoverAssetReference: "voice-one", sourceAudioEnabled: true, sourceAudioVolume: 0.35, sourceStartSeconds: 2 },
      { ...validInput.scenes[0], title: "Scene two", durationSeconds: 7, narration: "Second scene caption.", transition: "fade", voiceoverAssetReference: "" },
    ] });
    const silentClip = path.join(directory, "silent-source.mp4");
    await execFile(binaries.ffmpeg, ["-hide_banner", "-loop", "1", "-framerate", "30", "-t", "5", "-i", red, "-an", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-y", silentClip], { timeout: 20000, windowsHide: true });
    const rejectedOutput = path.join(directory, "rejected-render.mp4");
    await assert.rejects(renderVideoProjectWithFfmpeg({ project, sources: { sceneAssetPaths: [silentClip, blue], sceneVoiceoverPaths: [voice, null] }, outputPath: rejectedOutput, ffmpegPath: binaries.ffmpeg, ffprobePath: binaries.ffprobe }), /has no audio track/i);
    assert.equal(existsSync(rejectedOutput), false, "an invalid source-audio request produces no misleading partial export");
    const output = path.join(directory, "rendered.mp4");
    const result = await renderVideoProjectWithFfmpeg({ project, sources: { sceneAssetPaths: [redClip, blue], sceneVoiceoverPaths: [voice, null] }, outputPath: output, ffmpegPath: binaries.ffmpeg, ffprobePath: binaries.ffprobe });
    const file = await readFile(output);
    assert.ok(file.length > 1024, "the output should be a real MP4 file, not an empty status record");
    assert.equal(result.width, 720);
    assert.equal(result.height, 1280);
    assert.equal(result.hasMusic, false);
    assert.equal(result.hasVoiceover, true);
    assert.equal(result.durationSeconds, 10);
    const sampleFrame = async (atSeconds: number) => {
      const frame = await execFile(binaries.ffmpeg, ["-hide_banner", "-loglevel", "error", "-ss", String(atSeconds), "-i", output, "-frames:v", "1", "-vf", "scale=2:2", "-f", "rawvideo", "-pix_fmt", "rgb24", "pipe:1"], { timeout: 15000, windowsHide: true, encoding: "buffer", maxBuffer: 1024 });
      return frame.stdout as Buffer;
    };
    const firstScenePixel = await sampleFrame(1);
    const secondScenePixel = await sampleFrame(7);
    assert.ok(firstScenePixel[1]! > firstScenePixel[0]! + 50 && firstScenePixel[1]! > firstScenePixel[2]! + 50, "the two-second clip trim should start on the later green scene frames");
    assert.ok(secondScenePixel[2]! > secondScenePixel[0]! + 100, "the second rendered scene should contain the blue second input image after its fade-in");
    if (process.env.UAS_KEEP_VIDEO_TEST_EVIDENCE === "1") {
      const evidenceDirectory = path.join(process.cwd(), ".local-media", "video-acceptance");
      await mkdir(evidenceDirectory, { recursive: true });
      const suffix = Date.now();
      await copyFile(output, path.join(evidenceDirectory, `two-scene-portrait-${suffix}.mp4`));
      await execFile(binaries.ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-ss", "1", "-i", output, "-frames:v", "1", path.join(evidenceDirectory, `scene-one-${suffix}.png`)], { timeout: 15000, windowsHide: true });
      await execFile(binaries.ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-ss", "7", "-i", output, "-frames:v", "1", path.join(evidenceDirectory, `scene-two-${suffix}.png`)], { timeout: 15000, windowsHide: true });
    }
    const analysis = await execFile(binaries.ffmpeg, ["-hide_banner", "-i", output, "-af", "silencedetect=noise=-45dB:d=0.3", "-f", "null", "-"], { timeout: 15000, windowsHide: true }).catch((error: unknown) => {
      if (error && typeof error === "object" && "stderr" in error) return error as { stderr: string };
      throw error;
    });
    assert.match(analysis.stderr, /silence_start:\s*3(?:\.0+)?/i, "the first scene's recordings end at their scene boundary instead of leaking into scene two");
    const audioWindow = await execFile(binaries.ffmpeg, ["-hide_banner", "-loglevel", "error", "-ss", "1", "-t", "0.5", "-i", output, "-vn", "-ac", "1", "-ar", "8000", "-f", "f32le", "pipe:1"], { timeout: 15000, windowsHide: true, encoding: "buffer", maxBuffer: 1024 * 1024 });
    const pcm = audioWindow.stdout as Buffer;
    const samples = Array.from({ length: Math.floor(pcm.length / 4) }, (_, index) => pcm.readFloatLE(index * 4));
    const toneAmplitude = (frequency: number) => {
      let real = 0; let imaginary = 0;
      samples.forEach((sample, index) => {
        const phase = (2 * Math.PI * frequency * index) / 8000;
        real += sample * Math.cos(phase); imaginary += sample * Math.sin(phase);
      });
      return (2 * Math.hypot(real, imaginary)) / Math.max(1, samples.length);
    };
    assert.ok(toneAmplitude(440) > 0.005, "the uploaded scene voiceover is present in the encoded output audio");
    assert.ok(toneAmplitude(880) > 0.005, "the optional source-video audio is present in the encoded output mix");
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("manual long-video highlight ranges become clipped scenes with explicit start and end", () => {
  const built = buildScenesFromHighlightRanges("11111111-1111-4111-8111-111111111111", [
    { title: "Hook", startSeconds: 2, endSeconds: 7 },
    { title: "Close", startSeconds: 20, endSeconds: 28, narration: "Call to action" },
  ]);
  assert.equal(built.scenes.length, 2);
  assert.equal(built.scenes[0]?.sourceStartSeconds, 2);
  assert.equal(built.scenes[0]?.sourceEndSeconds, 7);
  assert.equal(built.scenes[0]?.durationSeconds, 5);
  assert.equal(built.scenes[0]?.shortClipPolicy, "error");
  assert.equal(built.scenes[1]?.narration, "Call to action");
  assert.equal(built.durationSeconds, 13);
  assert.throws(() => buildScenesFromHighlightRanges("11111111-1111-4111-8111-111111111111", [{ title: "Bad", startSeconds: 5, endSeconds: 5 }]), /later than its start/i);
});

test("structured research claims and caption cues validate with bounded limits", () => {
  const result = validateVideoProject({
    ...validInput,
    researchClaims: [{
      claim: "Customers can review content before publishing.",
      sourceUrl: "https://example.test/policy",
      status: "supported",
      checkedBy: "Editor",
      checkedAt: "2026-11-25",
      sceneIndexes: [0],
      origin: "manual",
    }],
    scenes: [{
      ...validInput.scenes[0],
      durationSeconds: 10,
      captionCues: [{ startSeconds: 1, endSeconds: 4, text: "First cue" }, { startSeconds: 5, endSeconds: 9, text: "Second cue" }],
      sourceEndSeconds: 8,
      shortClipPolicy: "freeze",
    }],
  });
  assert.equal(result.researchClaims[0]?.status, "supported");
  assert.deepEqual(result.researchClaims[0]?.sceneIndexes, [0]);
  assert.equal(result.researchClaims[0]?.origin, "manual");
  assert.equal(result.scenes[0]?.captionCues.length, 2);
  assert.equal(result.scenes[0]?.shortClipPolicy, "freeze");
  assert.equal(result.scenes[0]?.sourceEndSeconds, 8);
  assert.equal(researchProviderStatus().configured, false);
  assert.throws(() => validateVideoProject({
    ...validInput,
    researchClaims: [{ claim: "Invented", sourceUrl: "", status: "supported", checkedBy: "", checkedAt: "", sceneIndexes: [], origin: "provider" }],
  }), /configured research provider/i);
  assert.throws(() => validateVideoProject({
    ...validInput,
    scenes: [{ ...validInput.scenes[0], sourceStartSeconds: 5, sourceEndSeconds: 4 }],
  }), /clip end must be later/i);
});

test("manual reel packaging validates ranges, reorder, delete, and export snapshot", () => {
  const sourceId = "11111111-1111-4111-8111-111111111111";
  const collection = buildReelCollectionFromHighlights(sourceId, [
    { title: "Hook", startSeconds: 0, endSeconds: 4 },
    { title: "Offer", startSeconds: 4, endSeconds: 9, narration: "Buy today" },
  ]);
  assert.equal(collection.reels.length, 2);
  const reordered = reorderReelCollection(collection, 0, 1);
  assert.equal(reordered.reels[0]?.title, "Offer");
  const updated = updateReel(reordered, reordered.reels[0]!.id, { aspectRatio: "1:1", exportResolution: "HD" });
  assert.equal(updated.reels[0]?.aspectRatio, "1:1");
  const trimmed = deleteReel(updated, updated.reels[1]!.id);
  assert.equal(trimmed.reels.length, 1);
  const project = validateVideoProject({ ...validInput, reelCollection: trimmed, exportResolution: "HD" });
  const snapshot = projectSnapshotForReel(project, trimmed.reels[0]!);
  assert.equal(snapshot.scenes.length, 1);
  assert.equal(snapshot.scenes[0]?.assetReference, sourceId);
  assert.equal(snapshot.scenes[0]?.sourceStartSeconds, 4);
  assert.equal(snapshot.scenes[0]?.sourceEndSeconds, 9);
  const progress = summarizeReelPackProgress(trimmed.reels, [
    { id: "job-1", reelId: trimmed.reels[0]!.id, status: "SUCCEEDED", progress: 100, outputAssetId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", errorMessage: null },
  ]);
  assert.equal(progress.overallProgress, 100);
  assert.equal(progress.totals.succeeded, 1);
});

test("local renderer capability gates keep unverified 4K and long duration honest", () => {
  const lowRam = resolveLocalRendererCapabilityLimits({}, 8 * 1024 * 1024 * 1024);
  assert.equal(lowRam.maxDurationSeconds, 120);
  assert.ok(!lowRam.resolutions.includes("4K"));
  const verified = resolveLocalRendererCapabilityLimits({
    FFMPEG_ENABLE_4K: "true",
    FFMPEG_VERIFIED_4K: "true",
    FFMPEG_VERIFIED_MAX_DURATION_SECONDS: "600",
  }, 32 * 1024 * 1024 * 1024);
  assert.equal(verified.maxDurationSeconds, 600);
  assert.ok(verified.resolutions.includes("4K"));
  const enableOnly = resolveLocalRendererCapabilityLimits({ FFMPEG_ENABLE_4K: "true" }, 32 * 1024 * 1024 * 1024);
  assert.ok(!enableOnly.resolutions.includes("4K"), "enable alone must not advertise unverified 4K");
});

test("local FFmpeg renders Full HD landscape with music and logo when installed", async (context) => {
  clearLocalRendererStatusCache();
  const status = await resolveLocalRendererStatus();
  if (!status.configured) { context.skip("FFmpeg/ffprobe are not installed; Full HD music/logo evidence stays deferred."); return; }
  const directory = await mkdtemp(path.join(os.tmpdir(), "uas-ffmpeg-branded-"));
  try {
    const binaries = getLocalRendererBinaries();
    const scene = path.join(directory, "scene.png");
    const logo = path.join(directory, "logo.png");
    const ppm = (r: number, g: number, b: number) => Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.from(Array.from({ length: 64 * 64 }, () => [r, g, b]).flat())]);
    await writeFile(path.join(directory, "scene.ppm"), ppm(20, 90, 180));
    await writeFile(path.join(directory, "logo.ppm"), ppm(240, 240, 240));
    await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-i", path.join(directory, "scene.ppm"), scene], { timeout: 15000, windowsHide: true });
    await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-i", path.join(directory, "logo.ppm"), logo], { timeout: 15000, windowsHide: true });
    const music = path.join(directory, "music.wav");
    await execFile(binaries.ffmpeg, ["-hide_banner", "-f", "lavfi", "-i", "sine=frequency=330:duration=4", "-c:a", "pcm_s16le", "-y", music], { timeout: 15000, windowsHide: true });
    const project = validateVideoProject({
      ...validInput,
      durationSeconds: 10,
      aspectRatio: "16:9",
      exportResolution: "FULL_HD",
      musicSettings: { choice: "asset:music", volume: 0.25 },
      brandingSettings: { enabled: true, brandName: "North Star", primaryColor: "#0f766e", logoReference: "logo" },
      subtitleSettings: { enabled: true, language: "English", style: "Bold" },
      scenes: [{
        ...validInput.scenes[0],
        title: "Branded open",
        durationSeconds: 10,
        narration: "Full HD branded assembly.",
        captionCues: [{ startSeconds: 1, endSeconds: 4, text: "Timed cue" }],
        transition: "fade",
      }],
    });
    const output = path.join(directory, "branded-fullhd.mp4");
    const result = await renderVideoProjectWithFfmpeg({
      project,
      sources: { sceneAssetPaths: [scene], sceneVoiceoverPaths: [null], musicPath: music, logoPath: logo },
      outputPath: output,
      ffmpegPath: binaries.ffmpeg,
      ffprobePath: binaries.ffprobe,
    });
    assert.equal(result.width, 1920);
    assert.equal(result.height, 1080);
    assert.equal(result.hasMusic, true);
    assert.ok(result.fileSizeBytes > 1024);
    const probe = await execFile(binaries.ffprobe, ["-v", "error", "-show_entries", "stream=codec_type,width,height", "-of", "json", output], { timeout: 15000, windowsHide: true });
    const info = JSON.parse(probe.stdout) as { streams?: Array<{ codec_type?: string; width?: number; height?: number }> };
    assert.ok(info.streams?.some((stream) => stream.codec_type === "audio"));
    assert.ok(info.streams?.some((stream) => stream.codec_type === "video" && stream.width === 1920 && stream.height === 1080));
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("PPTX slide image extraction returns ordered raster media for presentation-to-video", () => {
  const crcTable = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let crc = i;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      table[i] = crc >>> 0;
    }
    return table;
  })();
  const crc32 = (bytes: Buffer) => {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
    return (crc ^ 0xffffffff) >>> 0;
  };
  const u16 = (value: number) => { const buffer = Buffer.alloc(2); buffer.writeUInt16LE(value); return buffer; };
  const u32 = (value: number) => { const buffer = Buffer.alloc(4); buffer.writeUInt32LE(value); return buffer; };
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/gZ8AAAAASUVORK5CYII=", "base64");
  const entries: Array<{ name: string; content: Buffer }> = [
    { name: "[Content_Types].xml", content: Buffer.from('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"></Types>') },
    { name: "_rels/.rels", content: Buffer.from('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>') },
    { name: "ppt/presentation.xml", content: Buffer.from('<?xml version="1.0"?><p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"></p:presentation>') },
    { name: "ppt/_rels/presentation.xml.rels", content: Buffer.from('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/></Relationships>') },
    { name: "ppt/slides/slide1.xml", content: Buffer.from('<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Launch</a:t><a:t>Verified claim</a:t></p:sld>') },
    { name: "ppt/slides/_rels/slide1.xml.rels", content: Buffer.from('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/></Relationships>') },
    { name: "ppt/media/image1.png", content: png },
  ];
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const compressed = deflateRawSync(entry.content);
    const crc = crc32(entry.content);
    const local = Buffer.concat([
      u32(0x04034b50), u16(20), u16(0), u16(8), u16(0), u16(0), u32(crc), u32(compressed.length), u32(entry.content.length), u16(name.length), u16(0), name, compressed,
    ]);
    const central = Buffer.concat([
      u32(0x02014b50), u16(20), u16(20), u16(0), u16(8), u16(0), u16(0), u32(crc), u32(compressed.length), u32(entry.content.length), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name,
    ]);
    localParts.push(local);
    centralParts.push(central);
    offset += local.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const archive = Buffer.concat([
    ...localParts,
    centralDirectory,
    u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(centralDirectory.length), u32(offset), u16(0),
  ]);
  const slides = extractPptxSlideImages(archive);
  assert.equal(slides.length, 1);
  assert.equal(slides[0]?.title, "Launch");
  assert.match(slides[0]?.narration ?? "", /Verified claim/);
  assert.equal(slides[0]?.mimeType, "image/png");
  assert.ok(slides[0]!.bytes.length > 20);
});

test("progressive conventional duration and 4K probes record honest hardware limits", async (context) => {
  clearLocalRendererStatusCache();
  const status = await resolveLocalRendererStatus(process.env, true);
  if (!status.configured) { context.skip("FFmpeg/ffprobe are not installed; progressive duration/4K probes stay deferred."); return; }
  const directory = await mkdtemp(path.join(os.tmpdir(), "uas-ffmpeg-limits-"));
  const evidenceDirectory = path.join(process.cwd(), ".local-media", "video-acceptance");
  await mkdir(evidenceDirectory, { recursive: true });
  const binaries = getLocalRendererBinaries();
  const results: Array<{ label: string; ok: boolean; seconds?: number; width?: number; height?: number; bytes?: number; error?: string; elapsedMs: number }> = [];
  try {
    const scene = path.join(directory, "scene.png");
    const ppm = Buffer.concat([Buffer.from("P6\n96 96\n255\n"), Buffer.from(Array.from({ length: 96 * 96 }, () => [30, 100, 160]).flat())]);
    await writeFile(path.join(directory, "scene.ppm"), ppm);
    await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-i", path.join(directory, "scene.ppm"), scene], { timeout: 15000, windowsHide: true });

    for (const durationSeconds of [15, 30, 60]) {
      const started = Date.now();
      try {
        const project = validateVideoProject({
          ...validInput,
          durationSeconds,
          exportResolution: "HD",
          aspectRatio: "9:16",
          scenes: [{ ...validInput.scenes[0], title: `Limit ${durationSeconds}s`, durationSeconds, narration: `Duration probe ${durationSeconds}` }],
        });
        const output = path.join(directory, `duration-${durationSeconds}.mp4`);
        const result = await renderVideoProjectWithFfmpeg({
          project,
          sources: { sceneAssetPaths: [scene], sceneVoiceoverPaths: [null] },
          outputPath: output,
          ffmpegPath: binaries.ffmpeg,
          ffprobePath: binaries.ffprobe,
        });
        const evidence = path.join(evidenceDirectory, `duration-probe-${durationSeconds}s-${Date.now()}.mp4`);
        await copyFile(output, evidence);
        results.push({ label: `HD ${durationSeconds}s`, ok: true, seconds: result.durationSeconds, width: result.width, height: result.height, bytes: result.fileSizeBytes, elapsedMs: Date.now() - started });
      } catch (error) {
        results.push({ label: `HD ${durationSeconds}s`, ok: false, error: error instanceof Error ? error.message : String(error), elapsedMs: Date.now() - started });
      }
    }

    const fourKStarted = Date.now();
    try {
      const project = validateVideoProject({
        ...validInput,
        durationSeconds: 10,
        exportResolution: "4K",
        aspectRatio: "16:9",
        scenes: [{ ...validInput.scenes[0], title: "4K probe", durationSeconds: 2, narration: "Four-K probe" }],
      });
      // Force a 2-second scene under a 10-second target.
      project.scenes[0]!.durationSeconds = 2;
      const output = path.join(directory, "fourk-probe.mp4");
      const result = await renderVideoProjectWithFfmpeg({
        project,
        sources: { sceneAssetPaths: [scene], sceneVoiceoverPaths: [null] },
        outputPath: output,
        ffmpegPath: binaries.ffmpeg,
        ffprobePath: binaries.ffprobe,
      });
      const evidence = path.join(evidenceDirectory, `fourk-probe-${Date.now()}.mp4`);
      await copyFile(output, evidence);
      results.push({ label: "4K 2s", ok: true, seconds: result.durationSeconds, width: result.width, height: result.height, bytes: result.fileSizeBytes, elapsedMs: Date.now() - fourKStarted });
    } catch (error) {
      results.push({ label: "4K 2s", ok: false, error: error instanceof Error ? error.message : String(error), elapsedMs: Date.now() - fourKStarted });
    }

    await writeFile(path.join(evidenceDirectory, "capability-probe-latest.json"), JSON.stringify({
      measuredAt: new Date().toISOString(),
      totalMemoryBytes: os.totalmem(),
      freeMemoryBytes: os.freemem(),
      advertisedMaxDurationSeconds: status.capabilities?.maxDurationSeconds ?? null,
      advertisedResolutions: status.capabilities?.resolutions ?? [],
      results,
    }, null, 2));

    assert.ok(results.some((item) => item.label.startsWith("HD 15") && item.ok), "15s HD probe must succeed when FFmpeg is installed");
    // 30-minute and routine 4K claims remain gated; this test only records probe evidence.
    console.info("[capability-probe]", JSON.stringify(results));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

