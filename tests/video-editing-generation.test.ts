import assert from "node:assert/strict";
import test from "node:test";
import { applyWorkspaceBrandKit } from "../features/video-studio/brand-kit";
import { buildMultiTrackTimeline, mergeAdjacentVideoScenes, splitVideoScene } from "../features/video-studio/editing";
import { discoverVideoGenerationProvider, resolveConfiguredVideoGenerationStatus } from "../features/ai-video/provider-registry";
import { estimateGenerationUsageUnits, estimateRenderUsageUnits, summarizeVideoUsage } from "../features/video-studio/usage";
import { buildSrtFromScenes, buildWebVttFromScenes } from "../features/video-studio/caption-export";
import { buildProductImageMarketingScenes } from "../features/video-studio/product-image-marketing";
import { applyVideoDeliveryPreset, getVideoDeliveryPreset } from "../features/video-studio/delivery-presets";
import { inspectPptxSlideImport } from "../features/assets/office-archive-validation";
import { resolveLocalSpeechProviderStatus, resolveLocalTranscriptionProviderStatus, clearSpeechDetectionCaches } from "../features/ai-media/speech-detection";
import type { VideoScene } from "../features/video-studio/service";
import { deflateRawSync } from "node:zlib";

function scene(partial: Partial<VideoScene> & Pick<VideoScene, "title" | "durationSeconds">): VideoScene {
  return {
    narration: "",
    visualDirection: "",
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
    ...partial,
  };
}

test("split and merge preserve shared media references", () => {
  const scenes = [scene({ title: "A", durationSeconds: 10, captionCues: [{ startSeconds: 1, endSeconds: 3, text: "hi" }, { startSeconds: 6, endSeconds: 8, text: "bye" }] })];
  const split = splitVideoScene(scenes, 0, 4);
  assert.equal(split.length, 2);
  assert.equal(split[0]?.durationSeconds, 4);
  assert.equal(split[1]?.durationSeconds, 6);
  assert.equal(split[0]?.captionCues.length, 1);
  assert.equal(split[1]?.captionCues[0]?.startSeconds, 2);
  const merged = mergeAdjacentVideoScenes(split, 0);
  assert.equal(merged.length, 1);
  assert.equal(merged[0]?.durationSeconds, 10);
  assert.equal(merged[0]?.captionCues.length, 2);
});

test("multi-track timeline includes video voice music caption and overlay lanes", () => {
  const timeline = buildMultiTrackTimeline({
    scenes: [
      scene({ title: "Open", durationSeconds: 5, voiceoverAssetReference: "22222222-2222-4222-8222-222222222222", captionCues: [{ startSeconds: 0, endSeconds: 2, text: "Hello" }] }),
      scene({ title: "Close", durationSeconds: 5 }),
    ],
    musicAssetId: "33333333-3333-4333-8333-333333333333",
    logoAssetId: "44444444-4444-4444-8444-444444444444",
  });
  assert.deepEqual(timeline.tracks, ["video", "voiceover", "music", "caption", "overlay"]);
  assert.equal(timeline.totalSeconds, 10);
  assert.ok(timeline.clips.some((clip) => clip.track === "music"));
  assert.ok(timeline.clips.some((clip) => clip.track === "overlay"));
});

test("brand kit applies name audience and voice without inventing a logo", () => {
  const next = applyWorkspaceBrandKit(
    {
      audience: "Anyone",
      voiceoverSettings: { enabled: false, gender: "female", style: "Warm", language: "Indian English", speed: 1, pitch: 0, volume: 1, pronunciation: [] },
      brandingSettings: { enabled: false, brandName: "", primaryColor: "#112233", logoReference: "logo-id" },
      presenterSettings: { enabled: false, description: "" },
    },
    { id: "b1", name: "Acme", description: "Clear B2B", audience: "Founders", voice: "Confident" },
  );
  assert.equal(next.brandingSettings.brandName, "Acme");
  assert.equal(next.brandingSettings.enabled, true);
  assert.equal(next.brandingSettings.logoReference, "logo-id");
  assert.equal(next.audience, "Founders");
  assert.equal(next.voiceoverSettings.style, "Confident");
});

test("usage estimators stay deterministic and summary aggregates statuses", () => {
  assert.equal(estimateRenderUsageUnits(25, "HD"), 3);
  assert.equal(estimateRenderUsageUnits(25, "FULL_HD"), 6);
  assert.equal(estimateGenerationUsageUnits(4), 20);
  const summary = summarizeVideoUsage([
    { units: 3, status: "RESERVED", jobKind: "RENDER" },
    { units: 6, status: "SETTLED", jobKind: "RENDER" },
    { units: 10, status: "REFUNDED", jobKind: "GENERATION" },
  ]);
  assert.deepEqual(summary, { reserved: 3, settled: 6, refunded: 10, byKind: { RENDER: 6 } });
});

test("AI provider adapters discover credentials but stay inactive without approval", async () => {
  const provider = discoverVideoGenerationProvider({ VIDEO_AI_PROVIDER: "runway", VIDEO_AI_API_KEY: "x" });
  assert.ok(provider);
  assert.equal(provider!.id, "runway-dev");
  const status = resolveConfiguredVideoGenerationStatus({ VIDEO_AI_PROVIDER: "runway", VIDEO_AI_API_KEY: "x" });
  assert.equal(status.configured, false);
  assert.match(status.message, /VIDEO_AI_PROVIDER_APPROVED/);
  await assert.rejects(
    () => provider!.submit({
      mode: "TEXT_TO_VIDEO",
      prompt: "test",
      durationSeconds: 5,
      aspectRatio: "16:9",
      resolution: "HD",
      language: "English",
      sourceAssetIds: [],
      idempotencyKey: "x",
    }),
    /APPROVED/,
  );
});

test("speech and transcription probes do not download weights", async () => {
  clearSpeechDetectionCaches();
  const speech = await resolveLocalSpeechProviderStatus({ PATH: "" });
  const asr = await resolveLocalTranscriptionProviderStatus({ PATH: "" });
  assert.equal(typeof speech.message, "string");
  assert.equal(typeof asr.message, "string");
  assert.match(speech.message + asr.message, /not configured|not found|not activated|detectable/i);
});

test("conventional caption export builds VTT and SRT from cues", () => {
  const scenes = [
    scene({ title: "A", durationSeconds: 5, captionCues: [{ startSeconds: 0, endSeconds: 2, text: "Hello" }] }),
    scene({ title: "B", durationSeconds: 5, narration: "World", captionCues: [] }),
  ];
  const vtt = buildWebVttFromScenes(scenes);
  const srt = buildSrtFromScenes(scenes);
  assert.match(vtt, /^WEBVTT/);
  assert.match(vtt, /Hello/);
  assert.match(vtt, /World/);
  assert.match(srt, /00:00:00,000 --> 00:00:02,000/);
  assert.match(srt, /Hello/);
});

test("product-image marketing builds conventional still scenes", () => {
  const result = buildProductImageMarketingScenes({
    productName: "Aurora Bottle",
    valueProposition: "Keeps drinks cold for 24 hours",
    callToAction: "Order today",
    imageAssetIds: ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"],
    secondsPerImage: 4,
  });
  assert.equal(result.creationMode, "product-image-marketing-video");
  assert.equal(result.scenes.length, 2);
  assert.equal(result.durationSeconds, 10);
  assert.match(result.script, /conventional still/i);
  assert.equal(result.scenes[0]?.assetReference, "11111111-1111-4111-8111-111111111111");
});

test("delivery presets apply aspect ratio and resolution without publishing", () => {
  const preset = getVideoDeliveryPreset("ig-reels");
  assert.ok(preset);
  const next = applyVideoDeliveryPreset({ aspectRatio: "16:9", exportResolution: "HD", durationSeconds: 90 }, "ig-reels");
  assert.equal(next.aspectRatio, "9:16");
  assert.equal(next.exportResolution, "FULL_HD");
  assert.equal(next.durationSeconds, 30);
});

test("PPTX import reports text-only slides as skipped", () => {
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
    { name: "ppt/_rels/presentation.xml.rels", content: Buffer.from('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide2.xml"/></Relationships>') },
    { name: "ppt/slides/slide1.xml", content: Buffer.from('<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Hero</a:t></p:sld>') },
    { name: "ppt/slides/_rels/slide1.xml.rels", content: Buffer.from('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/></Relationships>') },
    { name: "ppt/media/image1.png", content: png },
    { name: "ppt/slides/slide2.xml", content: Buffer.from('<?xml version="1.0"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:t>Text only agenda</a:t></p:sld>') },
    { name: "ppt/slides/_rels/slide2.xml.rels", content: Buffer.from('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>') },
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
  const report = inspectPptxSlideImport(archive);
  assert.equal(report.importedCount, 1);
  assert.equal(report.skippedSlides.length, 1);
  assert.equal(report.skippedSlides[0]?.slideNumber, 2);
  assert.match(report.skippedSlides[0]?.reason ?? "", /Text-only|LibreOffice/i);
  assert.match(report.message, /Imported 1 of 2/);
});
