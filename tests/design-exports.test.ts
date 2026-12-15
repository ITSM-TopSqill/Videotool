import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";
import { test } from "node:test";
import sharp from "sharp";
import { extractDocxParagraphs, validateOfficeArchive } from "../features/assets/office-archive-validation";
import { generateDesignExport } from "../features/design-studio/exports";
import { renderCreativePng } from "../features/creative-studio/png-renderer";
import { validateCreativeDesignInput } from "../features/creative-studio/service";

const document = {
  title: "Universal product launch",
  format: "Presentation",
  theme: "modern",
  brandId: null,
  pages: [
    { heading: "Designed to make work simpler", body: "A useful product story with editable copy and an image that stays an independent object.", highlight: "Launch with clarity.", imageAssetIds: ["image-1"] },
    { heading: "Built for many teams", body: "A second editable slide with a different focus.", highlight: "A clear next step.", imageAssetIds: [] },
  ],
};

function readZipEntries(input: Buffer) {
  const files = new Map<string, Buffer>(); const eocd = input.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  assert.notEqual(eocd, -1);
  const count = input.readUInt16LE(eocd + 10); let cursor = input.readUInt32LE(eocd + 16);
  for (let index = 0; index < count; index += 1) {
    assert.equal(input.readUInt32LE(cursor), 0x02014b50);
    const method = input.readUInt16LE(cursor + 10); const compressedSize = input.readUInt32LE(cursor + 20); const nameLength = input.readUInt16LE(cursor + 28);
    const extraLength = input.readUInt16LE(cursor + 30); const commentLength = input.readUInt16LE(cursor + 32); const localOffset = input.readUInt32LE(cursor + 42);
    const name = input.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    const localName = input.readUInt16LE(localOffset + 26); const localExtra = input.readUInt16LE(localOffset + 28); const start = localOffset + 30 + localName + localExtra;
    const compressed = input.subarray(start, start + compressedSize);
    files.set(name, method === 8 ? inflateRawSync(compressed) : Buffer.from(compressed));
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

const sourceImage = async () => ({ assetId: "image-1", bytes: await sharp({ create: { width: 640, height: 420, channels: 3, background: { r: 195, g: 117, b: 46 } } }).jpeg().toBuffer(), mimeType: "image/jpeg" });

test("server PNG renderer writes exact saved dimensions with crop, typography, and workspace images", async () => {
  const state = validateCreativeDesignInput({
    title: "Campaign", creativeType: "social-post", prompt: "A clear universal launch", aspectRatio: "4:5", sourceAssetIds: ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"],
    designState: { headline: "Made for every team", subtitle: "One clear promise", body: "A concise message for your audience.", cta: "Learn more", backgroundColor: "#172235", textColor: "#FFFFFF", accentColor: "#E8AD3D", layout: "editorial", fontFamily: "Georgia", sourceAssetId: "00000000-0000-4000-8000-000000000001", logoAssetId: "00000000-0000-4000-8000-000000000002", imageZoom: 1.4, imageOffsetX: 25, imageOffsetY: -10, textScale: 1.1, textAlignment: "center", verticalPosition: "center", paddingPercent: 9, lineSpacing: 1.15 },
  });
  const inputImage = await sourceImage();
  const output = await renderCreativePng({ design: { title: state.title, width: 1080, height: 1350, aspectRatio: "4:5", brief: state.brief, designState: state.designState }, source: inputImage, logo: inputImage });
  const meta = await sharp(output).metadata();
  assert.equal(meta.format, "png"); assert.equal(meta.width, 1080); assert.equal(meta.height, 1350); assert.ok(output.length > 10_000);
  assert.throws(() => validateCreativeDesignInput({ title: "Bad", creativeType: "social-post", prompt: "bad", aspectRatio: "4:5", sourceAssetIds: [], designState: { imageZoom: 99 } }), /Image zoom/);
  assert.throws(() => validateCreativeDesignInput({ title: "Missing source", creativeType: "social-post", prompt: "test", brief: { creationMode: "creative-to-creative" }, aspectRatio: "1:1", sourceAssetIds: [], designState: {} }), /Choose a saved creative/);
  const creativeSource = validateCreativeDesignInput({ title: "Variation", creativeType: "social-post", prompt: "Create a new direction", brief: { creationMode: "creative-to-creative", sourceCreativeId: "00000000-0000-4000-8000-000000000001" }, aspectRatio: "1:1", sourceAssetIds: ["00000000-0000-4000-8000-000000000002"], designState: { sourceAssetId: "00000000-0000-4000-8000-000000000002" } });
  assert.equal(creativeSource.brief.sourceCreativeId, "00000000-0000-4000-8000-000000000001");
});

test("saved layer positions, sizes, and ordering change the real PNG export", async () => {
  const inputImage = await sourceImage();
  const base = validateCreativeDesignInput({
    title: "Layered campaign", creativeType: "advertisement", prompt: "A composed layout", aspectRatio: "4:5",
    sourceAssetIds: ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"],
    designState: { headline: "A better everyday", subtitle: "Thoughtfully made", body: "Built for real working teams.", cta: "Explore", backgroundColor: "#172235", textColor: "#FFFFFF", accentColor: "#D9A344", layout: "editorial", sourceAssetId: "00000000-0000-4000-8000-000000000001", logoAssetId: "00000000-0000-4000-8000-000000000002", imageX: 0, imageY: 0, imageWidth: 100, imageHeight: 100, imageLayer: "background", textX: 8, textY: 56, textWidth: 84, logoX: 80, logoY: 6, logoWidth: 16 },
  });
  const makeDesign = (designState: typeof base.designState) => ({ title: base.title, width: 1080, height: 1350, aspectRatio: "4:5", brief: base.brief, designState });
  const normal = await renderCreativePng({ design: makeDesign(base.designState), source: inputImage, logo: inputImage });
  const repositioned = await renderCreativePng({ design: makeDesign({ ...base.designState, imageX: 18, imageY: 10, imageWidth: 68, imageHeight: 52, imageLayer: "foreground", textX: 14, textY: 44, textWidth: 70, logoX: 4, logoY: 8, logoWidth: 22, logoLayer: "below" }), source: inputImage, logo: inputImage });
  assert.notDeepEqual(normal, repositioned, "layer edits must change the actual saved PNG pixels");
  assert.deepEqual(await sharp(repositioned).metadata().then(({ width, height }) => ({ width, height })), { width: 1080, height: 1350 });
  assert.throws(() => validateCreativeDesignInput({ title: "Bad position", creativeType: "social-post", prompt: "test", aspectRatio: "4:5", sourceAssetIds: [], designState: { textX: 101 } }), /Text left position/);
});

test("PDF export has page objects, selectable text, embedded images, and A4 page dimensions", async () => {
  const result = await generateDesignExport("pdf", document, [await sourceImage()]);
  assert.equal(result.mimeType, "application/pdf"); assert.equal(result.bytes.subarray(0, 8).toString(), "%PDF-1.7");
  const pdf = result.bytes.toString("latin1");
  assert.match(pdf, /\/Count 2/); assert.match(pdf, /\/MediaBox \[0 0 595\.28 841\.89\]/); assert.match(pdf, /Designed to make work simpler/);
  assert.match(pdf, /\/Subtype \/Image/); assert.match(pdf, /\/Filter \/DCTDecode/); assert.match(pdf, /startxref\n\d+\n%%EOF$/);
});

test("DOCX export is an editable OOXML document with editable text and linked image content", async () => {
  const result = await generateDesignExport("docx", document, [await sourceImage()]);
  assert.equal(validateOfficeArchive(result.bytes, "docx"), result.mimeType);
  const entries = readZipEntries(result.bytes); const body = entries.get("word/document.xml")?.toString("utf8") ?? "";
  assert.match(body, /Designed to make work simpler/); assert.match(body, /<w:drawing>/); assert.match(body, /w:type="page"/);
  assert.ok(entries.has("word/media/image1.jpg")); assert.match(entries.get("word/_rels/document.xml.rels")?.toString("utf8") ?? "", /relationships\/image/);
});

test("bounded DOCX import extracts editable paragraph text without interpreting document markup", async () => {
  const result = await generateDesignExport("docx", document);
  const paragraphs = extractDocxParagraphs(result.bytes);
  assert.ok(paragraphs.includes("Designed to make work simpler"));
  assert.ok(paragraphs.includes("A useful product story with editable copy and an image that stays an independent object."));
  assert.ok(paragraphs.includes("A second editable slide with a different focus."));
  assert.ok(paragraphs.every((paragraph) => !paragraph.includes("<w:")));
  assert.throws(() => extractDocxParagraphs(Buffer.from("PK\\x03\\x04invalid")), /malformed or exceeds safe archive limits/);
});

test("PPTX export has independently editable text, shape and picture elements on separate slides", async () => {
  const result = await generateDesignExport("pptx", document, [await sourceImage()]);
  assert.equal(validateOfficeArchive(result.bytes, "pptx"), result.mimeType);
  const entries = readZipEntries(result.bytes); const slide1 = entries.get("ppt/slides/slide1.xml")?.toString("utf8") ?? "";
  const slide2 = entries.get("ppt/slides/slide2.xml")?.toString("utf8") ?? "";
  assert.match(slide1, /Designed to make work simpler/); assert.match(slide1, /<p:sp>/); assert.match(slide1, /<p:pic>/);
  assert.match(slide1, /r:embed="rId2"/); assert.match(slide2, /A second editable slide/);
  assert.ok(entries.has("ppt/media/image1.jpg")); assert.match(entries.get("ppt/presentation.xml")?.toString("utf8") ?? "", /type="screen16x9"/);
});
