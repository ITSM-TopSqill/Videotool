import sharp from "sharp";
import type { CreativeDesign } from "@/src/generated/prisma/client";
import type { CreativeDesignState } from "./service";

export type RenderImage = { bytes: Uint8Array; mimeType: string };
const sizeByRatio: Record<string, [number, number]> = { "1:1": [1080, 1080], "4:5": [1080, 1350], "9:16": [1080, 1920], "16:9": [1920, 1080], "1.91:1": [1200, 628], "3:2": [1200, 800] };
const escape = (value: string) => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
const fonts = new Set(["Arial", "Georgia", "Trebuchet MS", "system-ui"]);

function wrap(value: string, charLimit: number, maxLines: number) {
  const result: string[] = []; let line = "";
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > charLimit) { result.push(line); line = word; }
    else line = next;
    if (result.length === maxLines) break;
  }
  if (line && result.length < maxLines) result.push(line);
  return result;
}
function textLines(lines: string[], x: number, y: number, size: number, color: string, weight: number, align: string, lineHeight: number, font: string) {
  const anchor = align === "center" ? "middle" : align === "right" ? "end" : "start";
  return `<text x="${x}" y="${y}" fill="${color}" font-family="${escape(font)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="-0.02em">${lines.map((line, index) => `<tspan x="${x}" dy="${index === 0 ? 0 : lineHeight}">${escape(line)}</tspan>`).join("")}</text>`;
}
async function imageData(image: RenderImage, maxPixels = 80_000_000) {
  if (!image.mimeType.startsWith("image/")) throw new Error("Creative images must be image assets.");
  const converted = await sharp(Buffer.from(image.bytes), { failOn: "error", limitInputPixels: maxPixels }).rotate().jpeg({ quality: 90, mozjpeg: true }).toBuffer({ resolveWithObject: true });
  return { data: `data:image/jpeg;base64,${converted.data.toString("base64")}`, width: converted.info.width, height: converted.info.height };
}
function cropPlacement(image: { width: number; height: number }, width: number, height: number, state: CreativeDesignState) {
  const boxX = width * state.imageX / 100; const boxY = height * state.imageY / 100;
  const boxWidth = width * state.imageWidth / 100; const boxHeight = height * state.imageHeight / 100;
  const scale = Math.max(boxWidth / image.width, boxHeight / image.height) * state.imageZoom;
  const drawWidth = image.width * scale; const drawHeight = image.height * scale;
  return { boxX, boxY, boxWidth, boxHeight, x: boxX + (boxWidth - drawWidth) / 2 + state.imageOffsetX * boxWidth / 100, y: boxY + (boxHeight - drawHeight) / 2 + state.imageOffsetY * boxHeight / 100, width: drawWidth, height: drawHeight };
}

export async function renderCreativePng(input: {
  design: Pick<CreativeDesign, "title" | "aspectRatio" | "width" | "height" | "designState" | "brief">;
  source?: RenderImage | null;
  logo?: RenderImage | null;
}) {
  const state = input.design.designState as unknown as CreativeDesignState;
  const width = input.design.width; const height = input.design.height;
  const allowed = sizeByRatio[input.design.aspectRatio];
  if (!allowed || allowed[0] !== width || allowed[1] !== height || width > 4096 || height > 4096) throw new Error("The saved creative has unsupported export dimensions.");
  const pad = Math.round(width * state.paddingPercent / 100);
  const textX = width * state.textX / 100; const textY = height * state.textY / 100; const textWidth = Math.max(width * 0.2, width * state.textWidth / 100);
  const align = state.textAlignment === "center" || state.textAlignment === "right" ? state.textAlignment : state.layout === "split" ? "right" : "left";
  const x = align === "left" ? textX : align === "right" ? textX + textWidth : textX + textWidth / 2;
  const font = fonts.has(state.fontFamily) ? state.fontFamily : "Arial";
  const headlineSize = Math.round(width * (state.layout === "bold" ? 0.095 : 0.075) * state.textScale);
  const subtitleSize = Math.round(width * 0.032 * state.textScale); const bodySize = Math.round(width * 0.024 * state.textScale);
  const titleLines = wrap(state.headline || input.design.title, Math.max(8, Math.floor(textWidth / (headlineSize * 0.55))), 3);
  const subtitleLines = wrap(state.subtitle, Math.max(8, Math.floor(textWidth / (subtitleSize * 0.55))), 2);
  const bodyLines = wrap(state.body, Math.max(12, Math.floor(textWidth / (bodySize * 0.55))), 3);
  const lineScale = state.lineSpacing;
  const industry = String((input.design.brief as { industry?: string } | null)?.industry ?? "GENERAL BUSINESS").slice(0, 44).toLocaleUpperCase();
  const headlineY = textY + width * 0.045; let cursor = headlineY + titleLines.length * headlineSize * lineScale + width * 0.015;
  const title = textLines(titleLines, x, headlineY, headlineSize, state.textColor, 700, align, headlineSize * lineScale, font);
  const subtitle = textLines(subtitleLines, x, cursor, subtitleSize, state.textColor, 500, align, subtitleSize * 1.35 * lineScale, font); cursor += subtitleLines.length * subtitleSize * 1.35 * lineScale + width * 0.02;
  const body = textLines(bodyLines, x, cursor, bodySize, state.textColor, 400, align, bodySize * 1.45 * lineScale, font);
  const industryText = `<text x="${x}" y="${textY}" fill="${state.accentColor}" font-family="${escape(font)}" font-size="${Math.round(width * 0.025)}" font-weight="700" letter-spacing="0.14em" text-anchor="${align === "center" ? "middle" : align === "right" ? "end" : "start"}">${escape(industry)}</text>`;
  const markWidth = Math.round(width * 0.115); const markX = align === "left" ? x : align === "right" ? x - markWidth : x - markWidth / 2;
  const mark = `<rect x="${markX}" y="${textY - Math.round(width * 0.055)}" width="${markWidth}" height="${Math.max(7, Math.round(width * 0.008))}" rx="4" fill="${state.accentColor}"/>`;
  const ctaText = state.cta.trim(); const ctaSize = Math.round(width * 0.024);
  const ctaWidth = Math.min(width * 0.5, Math.max(width * 0.17, ctaText.length * ctaSize * 0.62 + pad * 0.8));
  const ctaX = align === "right" ? x - ctaWidth : align === "center" ? x - ctaWidth / 2 : x;
  const ctaY = Math.min(height - pad - Math.round(height * 0.062), cursor + bodyLines.length * bodySize * 1.45 * lineScale + width * 0.035); const cta = ctaText ? `<g><rect x="${ctaX}" y="${ctaY}" width="${ctaWidth}" height="${Math.round(height * 0.062)}" rx="${Math.round(width * 0.016)}" fill="${state.accentColor}"/><text x="${ctaX + ctaWidth / 2}" y="${ctaY + Math.round(height * 0.041)}" text-anchor="middle" fill="#172235" font-family="${escape(font)}" font-size="${ctaSize}" font-weight="700">${escape(ctaText)}</text></g>` : "";
  let source = "";
  if (input.source) {
    const image = await imageData(input.source); const placement = cropPlacement(image, width, height, state);
    source = `<defs><clipPath id="sourceClip"><rect x="${placement.boxX}" y="${placement.boxY}" width="${placement.boxWidth}" height="${placement.boxHeight}"/></clipPath></defs><image clip-path="url(#sourceClip)" href="${image.data}" x="${placement.x}" y="${placement.y}" width="${placement.width}" height="${placement.height}" preserveAspectRatio="none"/>`;
  }
  let logo = "";
  if (input.logo) {
    const image = await imageData(input.logo); const box = width * state.logoWidth / 100; const logoX = width * state.logoX / 100; const logoY = height * state.logoY / 100;
    const maxHeight = box * 0.7; const scale = Math.min(box / image.width, maxHeight / image.height); const logoW = image.width * scale; const logoH = image.height * scale;
    logo = `<image href="${image.data}" x="${logoX + (box - logoW) / 2}" y="${logoY + (maxHeight - logoH) / 2}" width="${logoW}" height="${logoH}" preserveAspectRatio="none"/>`;
  }
  const overlay = `<defs><linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#08111f" stop-opacity="0.08"/><stop offset="48%" stop-color="#08111f" stop-opacity="0.24"/><stop offset="100%" stop-color="#08111f" stop-opacity="0.86"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#shade)"/>`;
  const textLayer = `<g font-family="${escape(font)}">${mark}${industryText}${title}${subtitle}${body}${cta}</g>`;
  const background = `<rect width="${width}" height="${height}" fill="${state.backgroundColor}"/>`;
  const textLogoLayers = state.logoLayer === "below" ? `${logo}${textLayer}` : `${textLayer}${logo}`;
  const imageBehind = state.imageLayer === "background" ? source : ""; const imageFront = state.imageLayer === "foreground" ? source : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${background}${imageBehind}${overlay}${textLogoLayers}${imageFront}</svg>`;
  return sharp(Buffer.from(svg), { density: 72, limitInputPixels: 16_000_000 }).resize(width, height, { fit: "fill" }).png({ compressionLevel: 9 }).toBuffer();
}

export const creativeRenderDimensions = sizeByRatio;
