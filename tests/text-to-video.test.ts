import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { execFile as execFileCallback } from "node:child_process";
import test from "node:test";
import { getLocalRendererBinaries } from "../features/ai-video/local-renderer";
import { renderVideoProjectWithFfmpeg } from "../features/video-studio/ffmpeg-renderer";
import { buildImageSequenceScenes } from "../features/video-studio/image-sequence";
import { buildTextToVideoPlan, renderTextToVideoSceneCardPng } from "../features/video-studio/text-to-video";
import type { VideoProjectInput } from "../features/video-studio/service";

const execFile = promisify(execFileCallback);

test("Text-to-Video plan builds timed scenes from brief without inventing AI motion claims", () => {
  const plan = buildTextToVideoPlan({
    title: "Launch week film",
    brief: "Announce the spring collection.\nShow three hero looks.\nEnd with a shop-now call to action for city shoppers.",
    purpose: "Product education",
    audience: "Retail shoppers",
    language: "Indian English",
    visualStyle: "Cinematic",
    aspectRatio: "9:16",
    exportResolution: "HD",
    durationSeconds: 30,
  });
  assert.equal(plan.creationMode, "text-to-video");
  assert.equal(plan.assemblyKind, "conventional-text-cards");
  assert.match(plan.disclaimer, /Not AI video generation/i);
  assert.ok(plan.scenes.length >= 2);
  assert.equal(plan.scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0), plan.durationSeconds);
  assert.equal(plan.width, 720);
  assert.equal(plan.height, 1280);
  assert.match(plan.script, /Launch week film/);
});

test("Image Sequence builder creates ordered still scenes without claiming AI motion", () => {
  const result = buildImageSequenceScenes({
    imageAssetIds: [
      "11111111-1111-4111-8111-111111111111",
      "22222222-2222-4222-8222-222222222222",
    ],
    secondsPerImage: 5,
    titlePrefix: "Look",
  });
  assert.equal(result.creationMode, "image-sequence-to-video");
  assert.equal(result.scenes.length, 2);
  assert.equal(result.scenes[0]?.assetReference, "11111111-1111-4111-8111-111111111111");
  assert.equal(result.durationSeconds, 10);
  assert.match(result.disclaimer, /does not generate motion/i);
});

test("Text-to-Video scene cards render as real PNG frames", async () => {
  const plan = buildTextToVideoPlan({
    title: "Studio walkthrough",
    brief: "Open with the product promise.\nClose with brand name and next step.",
    visualStyle: "Clean and minimal",
    aspectRatio: "16:9",
    exportResolution: "HD",
    durationSeconds: 12,
    brandName: "Northline",
    primaryColor: "#0ea5e9",
  });
  const png = await renderTextToVideoSceneCardPng({
    plan,
    scene: plan.scenes[0]!,
    sceneIndex: 0,
    visualStyle: "Clean and minimal",
    brandName: "Northline",
    primaryColor: "#0ea5e9",
  });
  assert.ok(png.byteLength > 2000);
  assert.equal(png[0], 0x89);
  assert.equal(png[1], 0x50);
  assert.equal(png[2], 0x4e);
  assert.equal(png[3], 0x47);
});

test("Text-to-Video conventional cards assemble into an inspected MP4 when FFmpeg is available", async (t) => {
  const { ffmpeg, ffprobe } = getLocalRendererBinaries();
  try {
    await execFile(ffmpeg, ["-version"], { timeout: 5000, windowsHide: true });
    await execFile(ffprobe, ["-version"], { timeout: 5000, windowsHide: true });
  } catch {
    t.skip("FFmpeg/ffprobe are not available in this environment.");
    return;
  }

  const plan = buildTextToVideoPlan({
    title: "Text card acceptance",
    brief: "First beat introduces the offer.\nSecond beat states the benefit.\nThird beat closes with a clear call to action.",
    visualStyle: "Cinematic",
    aspectRatio: "9:16",
    exportResolution: "HD",
    durationSeconds: 12,
    brandName: "Universal AI Studio",
    primaryColor: "#4f46e5",
  });

  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "uas-t2v-"));
  try {
    const scenePaths: string[] = [];
    for (const [index, scene] of plan.scenes.entries()) {
      const png = await renderTextToVideoSceneCardPng({
        plan,
        scene,
        sceneIndex: index,
        visualStyle: "Cinematic",
        brandName: "Universal AI Studio",
        primaryColor: "#4f46e5",
      });
      const filePath = path.join(tempRoot, `scene-${index + 1}.png`);
      await writeFile(filePath, png);
      scenePaths.push(filePath);
    }

    const project: VideoProjectInput = {
      creationMode: "text-to-video",
      title: "Text card acceptance",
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
        title: scene.title,
        durationSeconds: scene.durationSeconds,
        narration: scene.narration,
        visualDirection: scene.visualDirection,
        presenterMode: "none",
        assetReference: `scene-${index + 1}`,
        voiceoverAssetReference: "",
        sourceAudioEnabled: false,
        sourceAudioVolume: 0.75,
        sourceStartSeconds: 0,
        sourceEndSeconds: null,
        shortClipPolicy: "loop",
        captionCues: [{ startSeconds: 0, endSeconds: Math.min(scene.durationSeconds, 3), text: scene.narration.slice(0, 80) }],
        transition: index === 0 ? "cut" : "fade",
      })),
      voiceoverSettings: { enabled: false, gender: "female", style: "Warm", language: "English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
      presenterSettings: { enabled: false, description: "" },
      subtitleSettings: { enabled: true, language: "English", style: "Clean" },
      musicSettings: { choice: "none", volume: 0.2 },
      brandingSettings: { enabled: true, brandName: "Universal AI Studio", primaryColor: "#4f46e5", logoReference: "" },
    };

    const outputPath = path.join(tempRoot, "text-to-video-acceptance.mp4");
    const rendered = await renderVideoProjectWithFfmpeg({
      project,
      sources: { sceneAssetPaths: scenePaths },
      outputPath,
    });

    assert.equal(rendered.width, 720);
    assert.equal(rendered.height, 1280);
    assert.ok(rendered.durationSeconds >= 11.5 && rendered.durationSeconds <= 12.5);
    assert.ok(rendered.fileSizeBytes > 20_000);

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
      format?: { duration?: string; format_name?: string };
    };
    assert.equal(info.streams?.[0]?.codec_name, "h264");
    assert.equal(info.streams?.[0]?.width, 720);
    assert.equal(info.streams?.[0]?.height, 1280);
    assert.match(info.format?.format_name || "", /mp4/i);

    const evidenceDir = path.join(process.cwd(), ".local-media", "video-acceptance");
    const evidencePath = path.join(evidenceDir, "text-to-video-latest.mp4");
    await mkdir(evidenceDir, { recursive: true });
    const bytes = await readFile(rendered.outputPath);
    await writeFile(evidencePath, bytes);
    await writeFile(path.join(evidenceDir, "text-to-video-latest.json"), JSON.stringify({
      mode: "text-to-video",
      assemblyKind: "conventional-text-cards",
      disclaimer: plan.disclaimer,
      width: rendered.width,
      height: rendered.height,
      durationSeconds: rendered.durationSeconds,
      fileSizeBytes: rendered.fileSizeBytes,
      sceneCount: plan.scenes.length,
      evidencePath: ".local-media/video-acceptance/text-to-video-latest.mp4",
      inspectedAt: new Date().toISOString(),
    }, null, 2));
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
