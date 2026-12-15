import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import sharp from "sharp";
import { getLocalRendererBinaries } from "../features/ai-video/local-renderer";
import { buildClipToVideoScenes } from "../features/video-studio/clip-to-video";
import { renderVideoProjectWithFfmpeg } from "../features/video-studio/ffmpeg-renderer";
import {
  buildImageToVideoScenes,
  composeImageToVideoGenerationPrompt,
  listImageToVideoAiModelCandidates,
  parseImageToVideoGenerationPrompt,
} from "../features/video-studio/image-to-video";
import { buildVideoToVideoScenes } from "../features/video-studio/video-to-video";
import type { VideoProjectInput } from "../features/video-studio/service";

const execFile = promisify(execFileCallback);

test("Image-to-Video conventional builder keeps still assembly distinct from AI motion", () => {
  const result = buildImageToVideoScenes({
    imageAssetIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"],
    prompt: "Product hero slowly reveals packaging details",
    negativePrompt: "blurry, watermark",
    motionDescription: "Gentle reveal of the bottle label",
    cameraMovement: "slow-push-in",
    subjectPreservation: "strict",
    visualConsistency: "balanced",
    aspectRatio: "9:16",
    exportResolution: "HD",
    secondsPerImage: 4,
    title: "Hero stills",
  });
  assert.equal(result.creationMode, "image-to-video");
  assert.equal(result.assemblyKind, "conventional-still-images");
  assert.match(result.disclaimer, /not AI-generated motion/i);
  assert.match(result.disclaimer, /Ken Burns/i);
  assert.equal(result.scenes.length, 2);
  assert.equal(result.scenes[0]?.assetReference, "11111111-1111-4111-8111-111111111111");
  assert.match(result.scenes[0]?.visualDirection || "", /AI motion pending/i);
  assert.match(result.generationPrompt, /\[\[uas-i2v-options\]\]/);
});

test("Image-to-Video prompt compose/parse round-trips motion controls", () => {
  const composed = composeImageToVideoGenerationPrompt({
    prompt: "Animate the skyline at dusk",
    negativePrompt: "text overlay",
    motionDescription: "clouds drift left",
    cameraMovement: "pan-left",
    subjectPreservation: "strict",
    visualConsistency: "off",
  });
  const parsed = parseImageToVideoGenerationPrompt(composed);
  assert.equal(parsed.prompt, "Animate the skyline at dusk");
  assert.equal(parsed.negativePrompt, "text overlay");
  assert.equal(parsed.motionDescription, "clouds drift left");
  assert.equal(parsed.cameraMovement, "pan-left");
  assert.equal(parsed.subjectPreservation, "strict");
  assert.equal(parsed.visualConsistency, "off");
});

test("Image-to-Video AI model candidates document license and hardware without downloading", () => {
  const candidates = listImageToVideoAiModelCandidates();
  assert.ok(candidates.some((item) => item.id.includes("wan")));
  assert.ok(candidates.every((item) => item.license && item.typicalVramGb && item.adapterIds.length));
});

test("Video-to-Video and Clip-to-Video conventional builders create ready storyboards", () => {
  const v2v = buildVideoToVideoScenes({
    sourceVideoAssetId: "33333333-3333-4333-8333-333333333333",
    prompt: "Cinematic color grade",
    startSeconds: 1,
    endSeconds: 6,
    durationSeconds: 5,
    includeSourceAudio: true,
  });
  assert.equal(v2v.creationMode, "video-to-video");
  assert.equal(v2v.scenes[0]?.sourceStartSeconds, 1);
  assert.equal(v2v.scenes[0]?.sourceEndSeconds, 6);
  assert.match(v2v.disclaimer, /not AI restyling/i);

  const clip = buildClipToVideoScenes({
    clips: [
      { assetId: "44444444-4444-4444-8444-444444444444", title: "A", durationSeconds: 3 },
      { assetId: "55555555-5555-4555-8555-555555555555", title: "B", durationSeconds: 4 },
    ],
    narrationSeed: "Quick montage",
  });
  assert.equal(clip.creationMode, "clip-to-video");
  assert.equal(clip.scenes.length, 2);
  assert.equal(clip.durationSeconds, 10);
});

test("Image-to-Video conventional stills assemble into an inspected MP4 when FFmpeg is available", async (t) => {
  const { ffmpeg, ffprobe } = getLocalRendererBinaries();
  try {
    await execFile(ffmpeg, ["-version"], { timeout: 5000, windowsHide: true });
    await execFile(ffprobe, ["-version"], { timeout: 5000, windowsHide: true });
  } catch {
    t.skip("FFmpeg/ffprobe are not available in this environment.");
    return;
  }

  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "uas-i2v-"));
  try {
    const imageA = path.join(tempRoot, "still-a.png");
    const imageB = path.join(tempRoot, "still-b.png");
    await sharp({
      create: { width: 720, height: 1280, channels: 3, background: { r: 30, g: 58, b: 138 } },
    }).png().toFile(imageA);
    await sharp({
      create: { width: 720, height: 1280, channels: 3, background: { r: 15, g: 118, b: 110 } },
    }).png().toFile(imageB);

    const plan = buildImageToVideoScenes({
      imageAssetIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"],
      prompt: "Acceptance still montage",
      motionDescription: "Requested AI motion remains blocked",
      cameraMovement: "static",
      aspectRatio: "9:16",
      exportResolution: "HD",
      secondsPerImage: 3,
      title: "I2V acceptance",
    });

    const project: VideoProjectInput = {
      creationMode: "image-to-video",
      title: "I2V acceptance",
      brief: "Acceptance brief",
      researchNotes: "",
      researchClaims: [],
      reelCollection: { sourceAssetId: "", reels: [] },
      durationSeconds: plan.durationSeconds,
      purpose: "Brand awareness",
      videoType: "Short-form social video",
      visualStyle: "Cinematic",
      audience: "General audience",
      industry: "General Business",
      location: "",
      language: "English",
      aspectRatio: "9:16",
      exportResolution: "HD",
      script: plan.script,
      scenes: plan.scenes.map((scene, index) => ({
        ...scene,
        assetReference: `local-${index}`,
      })),
      voiceoverSettings: { enabled: false, gender: "female", style: "Warm", language: "English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
      presenterSettings: { enabled: false, description: "" },
      subtitleSettings: { enabled: true, language: "English", style: "Clean" },
      musicSettings: { choice: "none", volume: 0.2 },
      brandingSettings: { enabled: true, brandName: "Universal AI Studio", primaryColor: "#4f46e5", logoReference: "" },
    };

    const outputPath = path.join(tempRoot, "image-to-video-acceptance.mp4");
    const rendered = await renderVideoProjectWithFfmpeg({
      project,
      sources: { sceneAssetPaths: [imageA, imageB] },
      outputPath,
    });

    assert.equal(rendered.width, 720);
    assert.equal(rendered.height, 1280);
    assert.ok(rendered.durationSeconds >= 5.5 && rendered.durationSeconds <= 6.5);
    assert.ok(rendered.fileSizeBytes > 8_000);

    const probe = await execFile(ffprobe, [
      "-v", "error",
      "-select_streams", "v:0",
      "-show_entries", "stream=codec_name,width,height",
      "-show_entries", "format=duration,format_name",
      "-of", "json",
      rendered.outputPath,
    ], { timeout: 15000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 });
    const info = JSON.parse(probe.stdout) as {
      streams?: Array<{ codec_name?: string; width?: number; height?: number }>;
      format?: { format_name?: string };
    };
    assert.equal(info.streams?.[0]?.codec_name, "h264");
    assert.match(info.format?.format_name || "", /mp4/i);

    const evidenceDir = path.join(process.cwd(), ".local-media", "video-acceptance");
    await mkdir(evidenceDir, { recursive: true });
    await writeFile(path.join(evidenceDir, "image-to-video-latest.mp4"), await readFile(rendered.outputPath));
    await writeFile(path.join(evidenceDir, "image-to-video-latest.json"), JSON.stringify({
      mode: "image-to-video",
      assemblyKind: "conventional-still-images",
      aiMotionExecuted: false,
      aiMotionBlockedReason: "No generative backend approved; laptop lacks CUDA VRAM for Wan-class I2V. Optional fal/Runway adapters remain gated.",
      disclaimer: plan.disclaimer,
      width: rendered.width,
      height: rendered.height,
      durationSeconds: rendered.durationSeconds,
      fileSizeBytes: rendered.fileSizeBytes,
      sceneCount: plan.scenes.length,
      evidencePath: ".local-media/video-acceptance/image-to-video-latest.mp4",
      inspectedAt: new Date().toISOString(),
    }, null, 2));
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
