import { inflateRawSync } from "node:zlib";

const MAX_ENTRIES = 300;
const MAX_COMPRESSED_TOTAL = 100 * 1024 * 1024;
const MAX_UNCOMPRESSED_TOTAL = 200 * 1024 * 1024;
const MAX_ENTRY_UNCOMPRESSED = 32 * 1024 * 1024;
const MAX_RATIO = 100;
const EOCD = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
export const officeArchiveLimits = { maxEntries: MAX_ENTRIES, maxCompressedBytes: MAX_COMPRESSED_TOTAL, maxDecompressedBytes: MAX_UNCOMPRESSED_TOTAL, maxEntryBytes: MAX_ENTRY_UNCOMPRESSED, maxCompressionRatio: MAX_RATIO };
type OfficeArchiveLimits = typeof officeArchiveLimits;

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function invalid(): never { throw new Error("The Office document is malformed or exceeds safe archive limits."); }

/** Validate a bounded OOXML package and keep any inflated entries in memory only. */
function readOfficeArchive(input: Uint8Array, kind: "docx" | "pptx", limits: OfficeArchiveLimits = officeArchiveLimits) {
  const bytes = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (bytes.length < 22 || bytes.length > limits.maxCompressedBytes) invalid();
  const lowerBound = Math.max(0, bytes.length - 65_557);
  let eocdOffset = -1;
  for (let offset = bytes.length - 22; offset >= lowerBound; offset--) if (bytes.readUInt32LE(offset) === EOCD) { eocdOffset = offset; break; }
  if (eocdOffset < 0) invalid();
  const disk = bytes.readUInt16LE(eocdOffset + 4);
  const centralDisk = bytes.readUInt16LE(eocdOffset + 6);
  const diskCount = bytes.readUInt16LE(eocdOffset + 8);
  const count = bytes.readUInt16LE(eocdOffset + 10);
  const centralSize = bytes.readUInt32LE(eocdOffset + 12);
  const centralOffset = bytes.readUInt32LE(eocdOffset + 16);
  const commentLength = bytes.readUInt16LE(eocdOffset + 20);
  if (disk !== 0 || centralDisk !== 0 || diskCount !== count || count < 3 || count > limits.maxEntries || eocdOffset + 22 + commentLength !== bytes.length) invalid();
  if (centralOffset + centralSize !== eocdOffset) invalid();

  const entries = new Map<string, Buffer>();
  const foldedNames = new Set<string>();
  let cursor = centralOffset;
  let compressedTotal = 0;
  let uncompressedTotal = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > eocdOffset || bytes.readUInt32LE(cursor) !== CENTRAL) invalid();
    const flags = bytes.readUInt16LE(cursor + 8);
    const method = bytes.readUInt16LE(cursor + 10);
    const expectedCrc = bytes.readUInt32LE(cursor + 16);
    const compressed = bytes.readUInt32LE(cursor + 20);
    const uncompressed = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const entryCommentLength = bytes.readUInt16LE(cursor + 32);
    const localOffset = bytes.readUInt32LE(cursor + 42);
    const externalAttributes = bytes.readUInt32LE(cursor + 38);
    const end = cursor + 46 + nameLength + extraLength + entryCommentLength;
    if (end > eocdOffset || !nameLength || (flags & 1) !== 0 || (flags & 0x40) !== 0 || (method !== 0 && method !== 8)) invalid();
    const name = bytes.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    const parts = name.split("/");
    if (name.includes("\\") || name.startsWith("/") || /^[a-z]:/i.test(name) || name.includes(":") || /[\u0000-\u001f\u007f]/.test(name) || parts.some((part) => part === ".." || part === "." || /[. ]$/.test(part)) || entries.has(name) || foldedNames.has(name.toLowerCase())) invalid();
    const unixMode = externalAttributes >>> 16;
    if ((unixMode & 0xf000) === 0xa000) invalid();
    if (uncompressed > limits.maxEntryBytes || compressedTotal + compressed > limits.maxCompressedBytes || uncompressedTotal + uncompressed > limits.maxDecompressedBytes) invalid();
    if (uncompressed > 0 && (compressed === 0 || uncompressed / compressed > limits.maxCompressionRatio)) invalid();
    if (localOffset + 30 > centralOffset || bytes.readUInt32LE(localOffset) !== LOCAL) invalid();
    const localFlags = bytes.readUInt16LE(localOffset + 6);
    const localMethod = bytes.readUInt16LE(localOffset + 8);
    const localCrc = bytes.readUInt32LE(localOffset + 14);
    const localCompressed = bytes.readUInt32LE(localOffset + 18);
    const localUncompressed = bytes.readUInt32LE(localOffset + 22);
    const localNameLength = bytes.readUInt16LE(localOffset + 26);
    const localExtraLength = bytes.readUInt16LE(localOffset + 28);
    const localName = bytes.subarray(localOffset + 30, localOffset + 30 + localNameLength).toString("utf8");
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataOffset + compressed;
    if (localFlags !== flags || localMethod !== method || localName !== name || dataEnd > centralOffset || (!(flags & 8) && (localCrc !== expectedCrc || localCompressed !== compressed || localUncompressed !== uncompressed))) invalid();
    let content: Buffer;
    try {
      const packed = bytes.subarray(dataOffset, dataEnd);
      content = method === 0 ? Buffer.from(packed) : inflateRawSync(packed, { maxOutputLength: limits.maxEntryBytes });
    } catch { return invalid(); }
    if (content.length !== uncompressed || crc32(content) !== expectedCrc) invalid();
    compressedTotal += compressed;
    uncompressedTotal += uncompressed;
    entries.set(name, content);
    foldedNames.add(name.toLowerCase());
    cursor = end;
  }
  if (cursor !== eocdOffset || compressedTotal > limits.maxCompressedBytes || uncompressedTotal > limits.maxDecompressedBytes) invalid();

  const types = entries.get("[Content_Types].xml")?.toString("utf8");
  const rels = entries.get("_rels/.rels")?.toString("utf8");
  const mainPath = kind === "docx" ? "word/document.xml" : "ppt/presentation.xml";
  const mainContent = entries.get(mainPath)?.toString("utf8");
  if (!types || !types.includes("<Types") || !rels || !rels.includes("relationships") || !mainContent || !mainContent.startsWith("<?xml")) invalid();
  if ([...entries.keys()].some((name) => /(^|\/)(vbaProject\.bin|embeddings\/|activeX\/|customUI\/)/i.test(name))) invalid();
  return entries;
}

export function validateOfficeArchive(input: Uint8Array, kind: "docx" | "pptx") {
  readOfficeArchive(input, kind);
  return kind === "docx" ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "application/vnd.openxmlformats-officedocument.presentationml.presentation";
}

function decodeXmlText(value: string) {
  return value.replace(/&#(x[0-9a-f]+|[0-9]+);/gi, (entity, code: string) => {
    const point = code[0]?.toLowerCase() === "x" ? Number.parseInt(code.slice(1), 16) : Number.parseInt(code, 10);
    return Number.isInteger(point) && point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
  }).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

/** Extract plain text only. XML is never interpreted as code, and ZIP limits are lower for this import path. */
export function extractDocxParagraphs(input: Uint8Array) {
  const limits: OfficeArchiveLimits = { maxEntries: 180, maxCompressedBytes: 20 * 1024 * 1024, maxDecompressedBytes: 40 * 1024 * 1024, maxEntryBytes: 8 * 1024 * 1024, maxCompressionRatio: 80 };
  const entries = readOfficeArchive(input, "docx", limits);
  const documentXml = entries.get("word/document.xml")?.toString("utf8");
  if (!documentXml) invalid();
  const paragraphs = [...documentXml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)].map(([, paragraph]) => {
    const text = [...(paragraph ?? "").matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map(([, item]) => decodeXmlText(item ?? "")).join("").trim();
    return text;
  }).filter(Boolean);
  const charCount = paragraphs.reduce((sum, item) => sum + item.length, 0);
  if (paragraphs.length === 0 || paragraphs.length > 240 || charCount > 48_000) throw new Error("This DOCX has no supported text or exceeds the import content limit.");
  return paragraphs;
}

export type PptxSlideImage = { slideNumber: number; fileName: string; bytes: Buffer; mimeType: "image/png" | "image/jpeg" | "image/webp"; title: string; narration: string };
export type PptxSkippedSlide = { slideNumber: number; title: string; reason: string };
export type PptxSlideImportReport = {
  slides: PptxSlideImage[];
  skippedSlides: PptxSkippedSlide[];
  slideCount: number;
  importedCount: number;
  message: string;
};

/** Extracts raster images and reports text-only / non-raster slides that cannot be assembled locally. */
export function inspectPptxSlideImport(input: Uint8Array): PptxSlideImportReport {
  const limits: OfficeArchiveLimits = { maxEntries: 300, maxCompressedBytes: 40 * 1024 * 1024, maxDecompressedBytes: 80 * 1024 * 1024, maxEntryBytes: 12 * 1024 * 1024, maxCompressionRatio: 80 };
  const entries = readOfficeArchive(input, "pptx", limits);
  const presentationRels = entries.get("ppt/_rels/presentation.xml.rels")?.toString("utf8") ?? "";
  const slideTargets = [...presentationRels.matchAll(/Target="(slides\/slide\d+\.xml)"/gi)].map((match) => match[1]!.replace(/\\/g, "/"));
  const orderedSlides = slideTargets.length
    ? slideTargets
    : [...entries.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name)).sort((a, b) => {
      const left = Number(/slide(\d+)/i.exec(a)?.[1] ?? 0);
      const right = Number(/slide(\d+)/i.exec(b)?.[1] ?? 0);
      return left - right;
    }).map((name) => name.replace(/^ppt\//i, ""));

  const slides: PptxSlideImage[] = [];
  const skippedSlides: PptxSkippedSlide[] = [];
  for (const [index, relativeSlide] of orderedSlides.entries()) {
    const slidePath = relativeSlide.startsWith("ppt/") ? relativeSlide : `ppt/${relativeSlide}`;
    const slideXml = entries.get(slidePath)?.toString("utf8") ?? "";
    const slideNumber = Number(/slide(\d+)/i.exec(slidePath)?.[1] ?? index + 1);
    const textChunks = [...slideXml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)].map(([, item]) => decodeXmlText(item ?? "").trim()).filter(Boolean);
    const title = textChunks[0]?.slice(0, 120) || `Slide ${slideNumber}`;
    const narration = textChunks.join(" ").slice(0, 3000);
    const relsPath = slidePath.replace(/slides\/(slide\d+\.xml)$/i, "slides/_rels/$1.rels");
    const relsXml = entries.get(relsPath)?.toString("utf8") ?? "";
    const allTargets = [...relsXml.matchAll(/Target="([^"]+)"/gi)].map((match) => match[1]!.replace(/\\/g, "/"));
    const mediaTargets = allTargets.filter((target) => /\.(png|jpe?g|webp)$/i.test(target));
    const vectorTargets = allTargets.filter((target) => /\.(emf|wmf|svg)$/i.test(target));
    let imported = false;
    for (const target of mediaTargets) {
      const mediaPath = target.startsWith("../")
        ? `ppt/${target.replace(/^\.\.\//, "")}`
        : target.startsWith("ppt/")
          ? target
          : `ppt/slides/${target}`;
      const normalized = mediaPath.replace(/\/+/g, "/");
      const bytes = entries.get(normalized);
      if (!bytes || bytes.length < 32) continue;
      const lower = normalized.toLowerCase();
      const mimeType = lower.endsWith(".png") ? "image/png" as const : lower.endsWith(".webp") ? "image/webp" as const : "image/jpeg" as const;
      const fileName = normalized.split("/").pop() || `slide-${slideNumber}.png`;
      slides.push({ slideNumber, fileName, bytes, mimeType, title, narration });
      imported = true;
      break;
    }
    if (!imported) {
      skippedSlides.push({
        slideNumber,
        title,
        reason: vectorTargets.length
          ? "Slide references vector drawings (EMF/WMF/SVG) only. Export as PNG/JPEG/WebP first; LibreOffice rasterization is not available."
          : textChunks.length
            ? "Text-only slide with no embedded PNG/JPEG/WebP. LibreOffice rasterization is not available."
            : "No embedded PNG/JPEG/WebP image found on this slide.",
      });
    }
  }
  if (!slides.length) {
    throw new Error("This presentation has no embedded PNG/JPEG/WebP slide images that can be assembled locally. Export slides as images or add raster media first.");
  }
  if (slides.length > 50) throw new Error("Import at most 50 slides for a conventional presentation-to-video assembly.");
  const message = skippedSlides.length
    ? `Imported ${slides.length} of ${orderedSlides.length} slides with embedded raster images. ${skippedSlides.length} slide(s) were skipped (text-only or non-raster). This is conventional still assembly, not AI narration.`
    : `Imported ${slides.length} slide still(s) with embedded raster images for conventional assembly. Not AI narration.`;
  return { slides, skippedSlides, slideCount: orderedSlides.length, importedCount: slides.length, message };
}

/** Extracts raster images referenced by presentation slides, in slide order. Vector drawings (EMF/WMF) are skipped. */
export function extractPptxSlideImages(input: Uint8Array): PptxSlideImage[] {
  return inspectPptxSlideImport(input).slides;
}
