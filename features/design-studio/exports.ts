import { deflateRawSync } from "node:zlib";
import sharp from "sharp";
import type { DesignDocumentInput, DesignPage } from "./service";

export type ExportImage = { assetId: string; bytes: Uint8Array; mimeType: string };
export type DesignExport = { bytes: Buffer; mimeType: string; extension: "pdf" | "docx" | "pptx" };
type NormalizedImage = { bytes: Buffer; width: number; height: number };
const ZIP_UTF8 = 0x0800;

function crc32(buffer: Buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(files: Array<{ name: string; data: Buffer }>) {
  const locals: Buffer[] = []; const centrals: Buffer[] = []; let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, "utf8"); const compressed = deflateRawSync(file.data); const checksum = crc32(file.data);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(ZIP_UTF8, 6); local.writeUInt16LE(8, 8);
    local.writeUInt32LE(checksum, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(file.data.length, 22); local.writeUInt16LE(name.length, 26); name.copy(local, 30);
    locals.push(local, compressed);
    const central = Buffer.alloc(46 + name.length);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(ZIP_UTF8, 8); central.writeUInt16LE(8, 10);
    central.writeUInt32LE(checksum, 16); central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(file.data.length, 24); central.writeUInt16LE(name.length, 28); central.writeUInt32LE(offset, 42); name.copy(central, 46);
    centrals.push(central); offset += local.length + compressed.length;
  }
  const centralBytes = Buffer.concat(centrals); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(centralBytes.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBytes, end]);
}

const xml = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
const asBuffer = (bytes: Uint8Array) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const colorFor = (theme: string) => theme === "warm" ? { ink: "332116", accent: "B96832", paper: "FFF8F1" } : theme === "modern" ? { ink: "142033", accent: "315C8A", paper: "F4F7FA" } : { ink: "172235", accent: "5348B8", paper: "F7F6FF" };
const flatten = (value: string) => value.normalize("NFKD").replace(/[^\x20-\x7E]/g, "?");
const pdfEscape = (value: string) => flatten(value).replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");

function lines(text: string, maxChars: number) {
  const result: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (current && `${current} ${word}`.length > maxChars) { result.push(current); current = word; }
      else current = current ? `${current} ${word}` : word;
    }
    if (current) result.push(current);
    if (!paragraph) result.push("");
  }
  return result;
}

async function normalizedImages(images: ExportImage[]) {
  const output = new Map<string, NormalizedImage>();
  for (const image of images) {
    if (!image.mimeType.startsWith("image/")) throw new Error("Only workspace images can be embedded in design exports.");
    const converted = await sharp(asBuffer(image.bytes), { failOn: "error", limitInputPixels: 80_000_000 }).rotate().jpeg({ quality: 88, mozjpeg: true }).toBuffer({ resolveWithObject: true });
    output.set(image.assetId, { bytes: converted.data, width: converted.info.width, height: converted.info.height });
  }
  return output;
}

function pageImages(page: DesignPage, imageMap: Map<string, NormalizedImage>) { return page.imageAssetIds.map((id) => ({ id, ...imageMap.get(id) })).filter((item): item is { id: string; bytes: Buffer; width: number; height: number } => Boolean(item.bytes)); }

function pdfObject(body: Buffer | string) { return Buffer.isBuffer(body) ? body : Buffer.from(body, "binary"); }
function pdfText(x: number, y: number, size: number, value: string, color: string, font = "F1") {
  const rgb = [0, 2, 4].map((index) => (Number.parseInt(color.slice(index, index + 2), 16) / 255).toFixed(3)).join(" ");
  return `BT /${font} ${size} Tf ${rgb} rg 1 0 0 1 ${x} ${y} Tm (${pdfEscape(value)}) Tj ET\n`;
}
function pdfColor(color: string) { return [0, 2, 4].map((index) => (Number.parseInt(color.slice(index, index + 2), 16) / 255).toFixed(3)).join(" "); }
function pdfWrap(text: string, max: number) { return lines(text, max); }

async function makePdf(document: DesignDocumentInput, imageMap: Map<string, NormalizedImage>) {
  const objects: Buffer[] = []; const add = (content: Buffer | string) => { objects.push(pdfObject(content)); return objects.length; };
  const catalogId = add(""); const pagesId = add(""); const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const fontBoldId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>"); const pages: number[] = [];
  const palette = colorFor(document.theme); const pageW = 595.28; const pageH = 841.89;
  for (const [pageIndex, page] of document.pages.entries()) {
    const content: string[] = [`q ${pdfColor(palette.paper)} rg 0 0 ${pageW} ${pageH} re f Q\n`];
    content.push(`q ${pdfColor(palette.accent)} rg 0 ${pageH - 10} ${pageW} 10 re f Q\n`);
    let y = pageH - 78;
    content.push(pdfText(58, y, 10, `${document.format.toUpperCase()}  /  ${pageIndex + 1} OF ${document.pages.length}`, palette.accent, "F2")); y -= 42;
    for (const line of pdfWrap(page.heading, 30).slice(0, 3)) { content.push(pdfText(58, y, 28, line, palette.ink, "F2")); y -= 34; }
    y -= 18;
    const imgs = pageImages(page, imageMap).slice(0, 4);
    const imageObjects: Array<{ name: string; objectId: number }> = [];
    if (imgs.length) {
      const grid = imgs.length === 1 ? [{ x: 58, y: 416, w: 479, h: 220 }] : imgs.map((_, i) => ({ x: 58 + (i % 2) * 246, y: 492 - Math.floor(i / 2) * 116, w: 230, h: 104 }));
      imgs.forEach((image, index) => {
        const imName = `Im${index + 1}`; const bytes = image.bytes;
        const objId = add(Buffer.concat([Buffer.from(`<< /Type /XObject /Subtype /Image /Width ${image.width} /Height ${image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`), bytes, Buffer.from("\nendstream")]));
        imageObjects.push({ name: imName, objectId: objId });
        const rect = grid[index]!;
        if (imgs.length === 1) {
          const scale = Math.min(rect.w / image.width, rect.h / image.height); const w = image.width * scale; const h = image.height * scale;
          content.push(`q ${w} 0 0 ${h} ${rect.x + (rect.w - w) / 2} ${rect.y + (rect.h - h) / 2} cm /${imName} Do Q\n`);
        } else content.push(`q ${rect.w} 0 0 ${rect.h} ${rect.x} ${rect.y} cm /${imName} Do Q\n`);
      });
      y = imgs.length === 1 ? 390 : 440;
    }
    for (const line of pdfWrap(page.body, 82).slice(0, 12)) { content.push(pdfText(58, y, 11, line, "425067")); y -= 17; }
    if (page.highlight) {
      y -= 6; content.push(`q 0.90 0.90 0.98 rg 58 ${Math.max(85, y - 56)} 479 58 re f Q\n`);
      pdfWrap(page.highlight, 78).slice(0, 2).forEach((line, index) => content.push(pdfText(74, Math.max(106, y - 25 - index * 18), 12, line, palette.ink, "F2")));
    }
    content.push(pdfText(58, 42, 8, `${document.title}  ·  ${pageIndex + 1}`, "768196"));
    const stream = Buffer.from(content.join(""), "binary"); const contentId = add(Buffer.concat([Buffer.from(`<< /Length ${stream.length} >>\nstream\n`), stream, Buffer.from("endstream")]));
    const xObjects = imageObjects.length ? `/XObject << ${imageObjects.map((item) => `/${item.name} ${item.objectId} 0 R`).join(" ")} >>` : "";
    pages.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${fontBoldId} 0 R >> ${xObjects} >> /Contents ${contentId} 0 R >>`));
  }
  objects[catalogId - 1] = pdfObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  objects[pagesId - 1] = pdfObject(`<< /Type /Pages /Kids [${pages.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`);
  let output = Buffer.from("%PDF-1.7\n%\xE2\xE3\xCF\xD3\n", "binary"); const offsets = [0];
  objects.forEach((object, index) => { offsets.push(output.length); output = Buffer.concat([output, Buffer.from(`${index + 1} 0 obj\n`), object, Buffer.from("\nendobj\n")]); });
  const xref = output.length; output = Buffer.concat([output, Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xref}\n%%EOF`)]);
  return output;
}

const wPara = (text: string, style: "Title" | "Heading1" | "Normal" | "Quote" = "Normal") => `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr><w:r><w:t xml:space="preserve">${xml(text)}</w:t></w:r></w:p>`;
function docxImage(imageIndex: number, relationshipId: string, widthEmu = 5_850_000, heightEmu = 2_750_000) {
  return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${widthEmu}" cy="${heightEmu}"/><wp:docPr id="${imageIndex}" name="Workspace image ${imageIndex}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${imageIndex}" name="Workspace image ${imageIndex}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${relationshipId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${widthEmu}" cy="${heightEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}
async function makeDocx(document: DesignDocumentInput, imageMap: Map<string, NormalizedImage>) {
  const files: Array<{ name: string; data: Buffer }> = []; const media: Array<{ id: string; file: string; bytes: Buffer }> = [];
  document.pages.forEach((page) => pageImages(page, imageMap).forEach((image) => { const id = `rId${media.length + 3}`; const file = `image${media.length + 1}.jpg`; media.push({ id, file, bytes: image.bytes }); }));
  let mediaIndex = 0; const body = document.pages.map((page, pageIndex) => {
    const items = [wPara(document.title, "Title"), wPara(page.heading, "Heading1"), wPara(`${document.format} · Page ${pageIndex + 1} of ${document.pages.length}`, "Normal")];
    pageImages(page, imageMap).forEach(() => { const item = media[mediaIndex++]!; items.push(docxImage(mediaIndex, item.id)); });
    if (page.body) items.push(...page.body.split(/\r?\n/).map((line) => wPara(line)));
    if (page.highlight) items.push(wPara(page.highlight, "Quote"));
    if (pageIndex < document.pages.length - 1) items.push("<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>");
    return items.join("");
  }).join("");
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  files.push({ name: "[Content_Types].xml", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`) });
  files.push({ name: "_rels/.rels", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`) });
  files.push({ name: "word/_rels/document.xml.rels", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${media.map((item) => `<Relationship Id="${item.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${item.file}"/>`).join("")}</Relationships>`) });
  files.push({ name: "word/document.xml", data: Buffer.from(documentXml) });
  files.push({ name: "word/styles.xml", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="180" w:line="300"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:rPr><w:b/><w:sz w:val="20"/><w:color w:val="${colorFor(document.theme).accent}"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:rPr><w:b/><w:sz w:val="44"/><w:color w:val="${colorFor(document.theme).ink}"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="${colorFor(document.theme).accent}"/></w:pBdr></w:pPr><w:rPr><w:b/><w:sz w:val="26"/></w:rPr></w:style></w:styles>`) });
  for (const item of media) files.push({ name: `word/media/${item.file}`, data: item.bytes });
  return zip(files);
}

function pptTextShape(id: number, name: string, x: number, y: number, cx: number, cy: number, text: string, size: number, color: string, bold = false) {
  const paragraphs = lines(text, Math.max(16, Math.floor(cx / (size * 800)))).map((line) => `<a:p><a:pPr algn="l"/><a:r><a:rPr lang="en-US" sz="${size * 100}" b="${bold ? 1 : 0}"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:latin typeface="Arial"/></a:rPr><a:t xml:space="preserve">${xml(line)}</a:t></a:r><a:endParaRPr lang="en-US"/></a:p>`).join("");
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${xml(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0" tIns="0" bIns="0"/><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`;
}
function pptRect(id: number, x: number, y: number, cx: number, cy: number, fill: string) {
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Brand accent"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
}
function pptImage(id: number, rid: string, x: number, y: number, cx: number, cy: number) {
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="Workspace image ${id}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln><a:noFill/></a:ln></p:spPr></p:pic>`;
}
async function makePptx(document: DesignDocumentInput, imageMap: Map<string, NormalizedImage>) {
  const files: Array<{ name: string; data: Buffer }> = []; const allImages: Array<{ file: string; bytes: Buffer }> = [];
  const slideXmls = document.pages.map((page, slideIndex) => {
    const images = pageImages(page, imageMap).slice(0, 4).map((image) => { const item = { file: `image${allImages.length + 1}.jpg`, bytes: image.bytes }; allImages.push(item); return item; });
    const accent = colorFor(document.theme).accent; const ink = colorFor(document.theme).ink;
    const items = [pptRect(2, 0, 0, 180_000, 6_858_000, accent), pptTextShape(3, "Slide heading", 600_000, 420_000, 10_800_000, 1_250_000, page.heading, 32, ink, true)];
    const bodyWidth = images.length ? 5_300_000 : 11_000_000;
    items.push(pptTextShape(4, "Slide body", 600_000, 1_950_000, bodyWidth, 3_000_000, page.body, 18, "46536A"));
    if (page.highlight) items.push(pptTextShape(5, "Highlight", 600_000, 5_400_000, bodyWidth, 800_000, page.highlight, 20, accent, true));
    images.forEach((image, index) => {
      const row = Math.floor(index / 2); const col = index % 2; const x = (images.length === 1 ? 6_300_000 : 6_300_000 + col * 3_100_000); const y = 2_000_000 + row * 2_000_000;
      items.push(pptImage(10 + index, `rId${index + 2}`, x, y, images.length === 1 ? 5_400_000 : 2_850_000, 1_700_000));
    });
    items.push(pptTextShape(20, "Footer", 600_000, 6_500_000, 11_800_000, 300_000, `${document.title}  ·  ${slideIndex + 1} / ${document.pages.length}`, 9, "7B8493"));
    const tree = `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${items.join("")}</p:spTree>`;
    const xmlText = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld name="${xml(document.title)}"><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${colorFor(document.theme).paper}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>${tree}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    const rels = `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>${images.map((image, index) => `<Relationship Id="rId${index + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${image.file}"/>`).join("")}</Relationships>`;
    return { xmlText, rels };
  });
  files.push({ name: "[Content_Types].xml", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>${slideXmls.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join("")}</Types>`) });
  files.push({ name: "_rels/.rels", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/></Relationships>`) });
  files.push({ name: "ppt/presentation.xml", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slideXmls.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 2}"/>`).join("")}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle><a:defPPr><a:defRPr lang="en-US"/></a:defPPr></p:defaultTextStyle></p:presentation>`) });
  files.push({ name: "ppt/_rels/presentation.xml.rels", data: Buffer.from(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>${slideXmls.map((_, i) => `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join("")}</Relationships>`) });
  files.push({ name: "ppt/slideMasters/slideMaster1.xml", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap accent1="7F7F7F" accent2="7F7F7F" accent3="7F7F7F" accent4="7F7F7F" accent5="7F7F7F" accent6="7F7F7F" bg1="lt1" bg2="lt2" tx1="dk1" tx2="dk2" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="1" r:id="rId1"/></p:sldLayoutIdLst><p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`) });
  files.push({ name: "ppt/slideMasters/_rels/slideMaster1.xml.rels", data: Buffer.from(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`) });
  files.push({ name: "ppt/slideLayouts/slideLayout1.xml", data: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`) });
  files.push({ name: "ppt/slideLayouts/_rels/slideLayout1.xml.rels", data: Buffer.from(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`) });
  slideXmls.forEach((slide, index) => { files.push({ name: `ppt/slides/slide${index + 1}.xml`, data: Buffer.from(slide.xmlText) }); files.push({ name: `ppt/slides/_rels/slide${index + 1}.xml.rels`, data: Buffer.from(slide.rels) }); });
  allImages.forEach((image) => files.push({ name: `ppt/media/${image.file}`, data: image.bytes }));
  return zip(files);
}

export async function generateDesignExport(format: string, document: DesignDocumentInput, images: ExportImage[] = []): Promise<DesignExport> {
  if (!["pdf", "docx", "pptx"].includes(format)) throw new Error("Choose PDF, DOCX, or PPTX for export.");
  const imageMap = await normalizedImages(images);
  if (format === "pdf") return { bytes: await makePdf(document, imageMap), mimeType: "application/pdf", extension: "pdf" };
  if (format === "docx") return { bytes: await makeDocx(document, imageMap), mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx" };
  return { bytes: await makePptx(document, imageMap), mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", extension: "pptx" };
}

export const designExportInternals = { zip, crc32, pdfEscape, xml };
