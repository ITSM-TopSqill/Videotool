import assert from "node:assert/strict";
import { execFile as execFileCallback } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import test from "node:test";
import sharp from "sharp";
import { getLocalRendererBinaries } from "../features/ai-video/local-renderer";
import { listIndependentVideoModelCatalog, preferredIndependentBackbones } from "../features/ai-video/model-catalog";
import { buildWan21InferencePlan } from "../features/ai-video/adapters/wan21-local";
import { VIDEO_CREATION_MODES } from "../features/ai-video/modes";
import { getVideoModeCompletionMatrix } from "../features/video-studio/mode-completion";
import { composeTextToVideoGenerationPrompt, parseTextToVideoGenerationPrompt } from "../features/video-studio/text-to-video";
import { composeVideoToVideoGenerationPrompt, parseVideoToVideoGenerationPrompt } from "../features/video-studio/video-to-video";
import { enhanceVideoWithConventionalFfmpeg } from "../features/video-studio/video-enhancement";
import { renderVideoProjectWithFfmpeg } from "../features/video-studio/ffmpeg-renderer";
import type { VideoProjectInput } from "../features/video-studio/service";

const execFile = promisify(execFileCallback);

test("mode completion matrix records conventional fallback and Wan A40 pilot AI evidence", () => {
  const matrix = getVideoModeCompletionMatrix();
  assert.equal(matrix.length, VIDEO_CREATION_MODES.length);
  for (const mode of VIDEO_CREATION_MODES) {
    assert.ok(matrix.some((row) => row.modeId === mode.id), `missing A–G row for ${mode.id}`);
  }
  assert.ok(matrix.every((mode) => !mode.fullyComplete));
  const t2v = matrix.find((mode) => mode.modeId === "text-to-video");
  assert.equal(t2v?.dimensions.C_conventional_processing.status, "verified_working");
  assert.match(t2v?.dimensions.C_conventional_processing.evidence || "", /fallback/i);
  assert.equal(t2v?.dimensions.E_successful_ai_inference.status, "verified_working");
  assert.match(t2v?.dimensions.E_successful_ai_inference.evidence || "", /Wan|A40|execution/i);
  assert.equal(t2v?.dimensions.F_output_quality_validation.status, "implemented_unverified");
  assert.match(t2v?.dimensions.F_output_quality_validation.evidence || "", /quality NOT verified|QUALITY_ACCEPTANCE/i);
  const i2v = matrix.find((mode) => mode.modeId === "image-to-video");
  assert.equal(i2v?.dimensions.E_successful_ai_inference.status, "verified_working");
  assert.match(i2v?.dimensions.E_successful_ai_inference.evidence || "", /Wan|A40|placeholder|still/i);
  assert.equal(i2v?.dimensions.F_output_quality_validation.status, "implemented_unverified");
  const product = matrix.find((mode) => mode.modeId === "product-image-marketing-video");
  assert.equal(product?.dimensions.C_conventional_processing.status, "verified_working");
  assert.notEqual(product?.dimensions.E_successful_ai_inference.status, "verified_working");
});

test("independent model catalog records license and hardware without claiming tested quality", () => {
  const catalog = listIndependentVideoModelCatalog();
  assert.ok(catalog.some((model) => model.id.includes("wan")));
  assert.ok(preferredIndependentBackbones().every((model) => model.commercialUse === "permitted-with-review"));
  assert.ok(catalog.every((model) =>
    /not tested|not verified|unit-tested|not loaded|open|pilot executed/i.test(model.testedQuality),
  ));
  const wan22 = catalog.find((model) => model.id === "wan-2.2-ti2v-5b");
  assert.ok(wan22);
  assert.match(wan22!.testedQuality, /not verified/i);
});

test("T2V and V2V AI prompt compose/parse round-trip", () => {
  const t2v = parseTextToVideoGenerationPrompt(composeTextToVideoGenerationPrompt({
    prompt: "A monsoon street at dusk",
    negativePrompt: "blur",
    stylePreset: "cinematic",
    cameraMovement: "slow-push-in",
    seed: 42,
  }));
  assert.equal(t2v.prompt, "A monsoon street at dusk");
  assert.equal(t2v.seed, 42);
  const v2v = parseVideoToVideoGenerationPrompt(composeVideoToVideoGenerationPrompt({
    prompt: "Turn daylight into neon night",
    transformStrength: "strong",
    preserveStructure: true,
  }));
  assert.equal(v2v.transformStrength, "strong");
  assert.equal(v2v.preserveStructure, true);
});

test("Wan21 inference plan is written without launching generate.py", () => {
  const plan = buildWan21InferencePlan(path.join(os.tmpdir(), "fake-wan-home"), {
    mode: "TEXT_TO_VIDEO",
    prompt: "city rain",
    durationSeconds: 3,
    aspectRatio: "9:16",
    sourceAssetIds: [],
  });
  assert.match(plan.blockedReason, /not launched/i);
  assert.ok(plan.plannedCommand.includes("python"));
});

test("conventional enhancement produces an inspected MP4 distinct from AI", async (t) => {
  const { ffmpeg, ffprobe } = getLocalRendererBinaries();
  try {
    await execFile(ffmpeg, ["-version"], { timeout: 5000, windowsHide: true });
    await execFile(ffprobe, ["-version"], { timeout: 5000, windowsHide: true });
  } catch {
    t.skip("FFmpeg/ffprobe unavailable");
    return;
  }

  const tempRoot = await mkdtemp(path.join(os.tmpdir(), "uas-enhance-"));
  try {
    const still = path.join(tempRoot, "still.png");
    await sharp({ create: { width: 640, height: 360, channels: 3, background: { r: 40, g: 40, b: 80 } } }).png().toFile(still);
    const sourceProject: VideoProjectInput = {
      creationMode: "video-enhancement",
      title: "Enhance source",
      brief: "source",
      researchNotes: "",
      researchClaims: [],
      reelCollection: { sourceAssetId: "", reels: [] },
      durationSeconds: 2,
      purpose: "Brand awareness",
      videoType: "Short-form social video",
      visualStyle: "Cinematic",
      audience: "General",
      industry: "General Business",
      location: "",
      language: "English",
      aspectRatio: "16:9",
      exportResolution: "HD",
      script: "",
      scenes: [{
        title: "Source",
        durationSeconds: 2,
        narration: "",
        visualDirection: "source still",
        presenterMode: "none",
        assetReference: "local",
        voiceoverAssetReference: "",
        sourceAudioEnabled: false,
        sourceAudioVolume: 0.75,
        sourceStartSeconds: 0,
        sourceEndSeconds: null,
        shortClipPolicy: "loop",
        captionCues: [],
        transition: "cut",
      }],
      voiceoverSettings: { enabled: false, gender: "female", style: "Warm", language: "English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
      presenterSettings: { enabled: false, description: "" },
      subtitleSettings: { enabled: false, language: "English", style: "Clean" },
      musicSettings: { choice: "none", volume: 0.2 },
      brandingSettings: { enabled: false, brandName: "", primaryColor: "#4f46e5", logoReference: "" },
    };
    const sourceMp4 = path.join(tempRoot, "source.mp4");
    await renderVideoProjectWithFfmpeg({
      project: sourceProject,
      sources: { sceneAssetPaths: [still] },
      outputPath: sourceMp4,
    });
    const enhancedPath = path.join(tempRoot, "enhanced.mp4");
    const result = await enhanceVideoWithConventionalFfmpeg({
      inputPath: sourceMp4,
      outputPath: enhancedPath,
      targetLongEdge: 1280,
      denoise: true,
      interpolateToFps: null,
    });
    assert.equal(result.assemblyKind, "conventional-ffmpeg-enhancement");
    assert.match(result.disclaimer, /not AI/i);

    const probe = await execFile(ffprobe, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_name,width,height", "-of", "json", enhancedPath], { timeout: 15000, windowsHide: true });
    const info = JSON.parse(probe.stdout) as { streams?: Array<{ codec_name?: string; width?: number; height?: number }> };
    assert.equal(info.streams?.[0]?.codec_name, "h264");
    assert.equal(info.streams?.[0]?.width, 1280);

    const evidenceDir = path.join(process.cwd(), ".local-media", "video-acceptance");
    await mkdir(evidenceDir, { recursive: true });
    await writeFile(path.join(evidenceDir, "video-enhancement-conventional-latest.mp4"), await readFile(enhancedPath));
    await writeFile(path.join(evidenceDir, "video-enhancement-conventional-latest.json"), JSON.stringify({
      assemblyKind: result.assemblyKind,
      aiEnhancementExecuted: false,
      disclaimer: result.disclaimer,
      filtersApplied: result.filtersApplied,
      width: info.streams?.[0]?.width,
      height: info.streams?.[0]?.height,
      inspectedAt: new Date().toISOString(),
    }, null, 2));
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});
