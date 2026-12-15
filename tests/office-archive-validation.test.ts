import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { test } from "node:test";
import { validateOfficeArchive } from "../features/assets/office-archive-validation";
import { detectVideoAssetMime } from "../features/video-studio/media-assets";

function crc32(data: Buffer) {
  let crc = 0xffffffff;
  for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries: Array<[string, string]>) {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of entries) {
    const nameBytes = Buffer.from(name);
    const content = Buffer.from(text);
    const compressed = deflateRawSync(content);
    const crc = crc32(content);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(content.length, 22); local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, compressed);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800, 8); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(content.length, 24); central.writeUInt16LE(nameBytes.length, 28); central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const centralBytes = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}

const baseDocx = () => zip([
  ["[Content_Types].xml", "<?xml version=\"1.0\"?><Types><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>"],
  ["_rels/.rels", "<?xml version=\"1.0\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship/></Relationships>"],
  ["word/document.xml", "<?xml version=\"1.0\"?><document/>"],
]);

test("valid bounded DOCX/PPTX packages are recognized without extraction", () => {
  assert.equal(detectVideoAssetMime(baseDocx()), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  const pptx = zip([
    ["[Content_Types].xml", "<?xml version=\"1.0\"?><Types><Override PartName=\"/ppt/presentation.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml\"/></Types>"],
    ["_rels/.rels", "<?xml version=\"1.0\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship/></Relationships>"],
    ["ppt/presentation.xml", "<?xml version=\"1.0\"?><presentation/>"],
  ]);
  assert.equal(validateOfficeArchive(pptx, "pptx"), "application/vnd.openxmlformats-officedocument.presentationml.presentation");
});

test("malformed archives, traversal paths, package spoofing, and high-ratio entries are rejected", () => {
  assert.throws(() => validateOfficeArchive(Buffer.from("PK\\x03\\x04fake [Content_Types].xml word/document.xml"), "docx"));
  const traversal = zip([["../evil", "x"], ["[Content_Types].xml", "<Types/>"] , ["_rels/.rels", "<Relationships/>"], ["word/document.xml", "<?xml?><document/>"]]);
  assert.throws(() => validateOfficeArchive(traversal, "docx"));
  const bomb = zip([["[Content_Types].xml", "<Types/>"], ["_rels/.rels", "<Relationships/>"], ["word/document.xml", "<?xml?><document/>"], ["word/bloat.xml", "A".repeat(5000)]]);
  assert.throws(() => validateOfficeArchive(bomb, "docx"));
});

test("PDF acceptance checks header, catalog, and end marker", () => {
  assert.equal(detectVideoAssetMime(Buffer.from("%PDF-1.7\n/Type /Catalog\n" + " ".repeat(40) + "\n%%EOF")), "application/pdf");
  assert.equal(detectVideoAssetMime(Buffer.from("%PDF-1.7\nnot really a complete pdf")), null);
});
