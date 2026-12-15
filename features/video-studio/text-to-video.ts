import "server-only";
import sharp from "sharp";
import { getRenderDimensions } from "@/features/video-studio/render-dimensions";
import { saveVideoAsset } from "@/features/video-studio/media-assets";
import type { VideoScene } from "@/features/video-studio/service";
export {
  composeTextToVideoGenerationPrompt,
  parseTextToVideoGenerationPrompt,
  type TextToVideoAiSettings,
} from "@/features/video-studio/text-to-video-prompt";

export type TextToVideoPlanInput = {
  title: string;
  brief: string;
  script?: string;
  purpose?: string;
  audience?: string;
  language?: string;
  visualStyle?: string;
  aspectRatio: string;
  exportResolution: string;
  durationSeconds: number;
  brandName?: string;
  primaryColor?: string;
};

export type TextToVideoPlannedScene = {
  title: string;
  narration: string;
  visualDirection: string;
  durationSeconds: number;
  body: string;
  accentLabel: string;
};

export type TextToVideoPlan = {
  creationMode: "text-to-video";
  script: string;
  durationSeconds: number;
  width: number;
  height: number;
  scenes: TextToVideoPlannedScene[];
  assemblyKind: "conventional-text-cards";
  disclaimer: string;
};

const DISCLAIMER =
  "Conventional text-card / storyboard assembly from your brief and script. Not AI video generation. This path is preserved as a production fallback. Genuine AI Text-to-Video remains an open requirement until approved inference succeeds.";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function wrapWords(value: string, charLimit: number, maxLines: number) {
  const result: string[] = [];
  let line = "";
  for (const word of value.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && next.length > charLimit) {
      result.push(line);
      line = word;
    } else {
      line = next;
    }
    if (result.length === maxLines) break;
  }
  if (line && result.length < maxLines) result.push(line);
  return result;
}

function stylePalette(visualStyle: string, primaryColor?: string) {
  const accent = primaryColor && /^#[0-9a-fA-F]{6}$/.test(primaryColor) ? primaryColor : "#4f46e5";
  const normalized = visualStyle.trim().toLowerCase();
  if (normalized.includes("documentary")) return { background: "#1c1917", panel: "#292524", text: "#fafaf9", muted: "#a8a29e", accent };
  if (normalized.includes("minimal")) return { background: "#f8fafc", panel: "#ffffff", text: "#0f172a", muted: "#64748b", accent };
  if (normalized.includes("energetic")) return { background: "#0f172a", panel: "#1e293b", text: "#f8fafc", muted: "#94a3b8", accent: "#f97316" };
  if (normalized.includes("editorial")) return { background: "#111827", panel: "#1f2937", text: "#f9fafb", muted: "#9ca3af", accent: "#e11d48" };
  return { background: "#0b1220", panel: "#111827", text: "#f8fafc", muted: "#94a3b8", accent };
}

/** Splits brief/script into timed scene beats without inventing facts. */
export function buildTextToVideoPlan(input: TextToVideoPlanInput): TextToVideoPlan {
  const title = input.title.trim();
  const brief = input.brief.trim();
  if (!title || title.length > 120) throw new Error("Video title must be between 1 and 120 characters.");
  if (!brief || brief.length > 5000) throw new Error("Creative brief must be between 1 and 5000 characters.");
  const durationSeconds = Math.max(10, Math.min(1800, Math.floor(input.durationSeconds)));
  const { width, height } = getRenderDimensions(input.aspectRatio, input.exportResolution);

  const scriptSource = (input.script?.trim() || "").slice(0, 20000);
  const paragraphs = (scriptSource || brief)
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= 280) {
      chunks.push(paragraph);
      continue;
    }
    const sentences = paragraph.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);
    let bucket = "";
    for (const sentence of sentences) {
      const next = bucket ? `${bucket} ${sentence}` : sentence;
      if (next.length > 280 && bucket) {
        chunks.push(bucket);
        bucket = sentence;
      } else {
        bucket = next;
      }
    }
    if (bucket) chunks.push(bucket);
  }
  if (!chunks.length) chunks.push(brief.slice(0, 280));

  const maxScenes = Math.min(24, Math.max(2, Math.ceil(durationSeconds / 8)));
  const sceneBodies = chunks.slice(0, maxScenes);
  while (sceneBodies.length < 2) sceneBodies.push(brief.slice(0, 220));

  const perScene = Math.max(3, Math.floor(durationSeconds / sceneBodies.length));
  let assigned = 0;
  const scenes: TextToVideoPlannedScene[] = sceneBodies.map((body, index) => {
    const isLast = index === sceneBodies.length - 1;
    const sceneDuration = isLast ? Math.max(3, durationSeconds - assigned) : perScene;
    assigned += sceneDuration;
    const sceneTitle = index === 0
      ? title.slice(0, 120)
      : wrapWords(body, 42, 1)[0]?.slice(0, 120) || `Scene ${index + 1}`;
    return {
      title: sceneTitle,
      narration: body.slice(0, 3000),
      visualDirection: `Text-card scene ${index + 1} of ${sceneBodies.length}. ${DISCLAIMER}`,
      durationSeconds: sceneDuration,
      body: body.slice(0, 420),
      accentLabel: (input.purpose || input.audience || "Text to video").slice(0, 48).toUpperCase(),
    };
  });

  const script = [
    scriptSource || [
      `Title: ${title}`,
      input.purpose ? `Purpose: ${input.purpose}` : "",
      input.audience ? `Audience: ${input.audience}` : "",
      input.language ? `Language: ${input.language}` : "",
      "",
      brief,
      "",
      ...scenes.map((scene, index) => `Scene ${index + 1} (${scene.durationSeconds}s): ${scene.narration}`),
    ].filter(Boolean).join("\n"),
    "",
    DISCLAIMER,
  ].join("\n").slice(0, 20000);

  return {
    creationMode: "text-to-video",
    script,
    durationSeconds: Math.max(10, scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0)),
    width,
    height,
    scenes,
    assemblyKind: "conventional-text-cards",
    disclaimer: DISCLAIMER,
  };
}

/** Renders one professional still frame for a text-to-video scene. Not generative AI. */
export async function renderTextToVideoSceneCardPng(input: {
  plan: TextToVideoPlan;
  scene: TextToVideoPlannedScene;
  sceneIndex: number;
  visualStyle?: string;
  brandName?: string;
  primaryColor?: string;
}): Promise<Buffer> {
  const { width, height } = input.plan;
  const palette = stylePalette(input.visualStyle || "Cinematic", input.primaryColor);
  const pad = Math.round(Math.min(width, height) * 0.08);
  const titleSize = Math.round(Math.min(width, height) * 0.055);
  const bodySize = Math.round(Math.min(width, height) * 0.032);
  const labelSize = Math.round(Math.min(width, height) * 0.022);
  const titleLines = wrapWords(input.scene.title, Math.max(10, Math.floor((width - pad * 2) / (titleSize * 0.52))), 3);
  const bodyLines = wrapWords(input.scene.body, Math.max(14, Math.floor((width - pad * 2) / (bodySize * 0.52))), 7);
  const brand = (input.brandName || "").trim().slice(0, 60);
  const counter = `${input.sceneIndex + 1} / ${input.plan.scenes.length}`;

  const titleSvg = titleLines.map((line, index) =>
    `<tspan x="${pad}" dy="${index === 0 ? 0 : Math.round(titleSize * 1.2)}">${escapeXml(line)}</tspan>`,
  ).join("");
  const bodySvg = bodyLines.map((line, index) =>
    `<tspan x="${pad}" dy="${index === 0 ? 0 : Math.round(bodySize * 1.35)}">${escapeXml(line)}</tspan>`,
  ).join("");

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette.background}"/>
      <stop offset="100%" stop-color="${palette.panel}"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <rect x="${Math.round(width * 0.04)}" y="${Math.round(height * 0.04)}" width="${Math.round(width * 0.015)}" height="${Math.round(height * 0.92)}" rx="8" fill="${palette.accent}"/>
  <text x="${pad}" y="${Math.round(height * 0.11)}" fill="${palette.accent}" font-family="Segoe UI, Arial, sans-serif" font-size="${labelSize}" font-weight="700" letter-spacing="0.16em">${escapeXml(input.scene.accentLabel)}</text>
  <text x="${pad}" y="${Math.round(height * 0.22)}" fill="${palette.text}" font-family="Segoe UI, Arial, sans-serif" font-size="${titleSize}" font-weight="700">${titleSvg}</text>
  <text x="${pad}" y="${Math.round(height * 0.42)}" fill="${palette.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="${bodySize}" font-weight="400">${bodySvg}</text>
  <text x="${pad}" y="${height - pad}" fill="${palette.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="${labelSize}" font-weight="600">${escapeXml(brand || "Universal AI Studio")} · ${escapeXml(counter)}</text>
  <text x="${width - pad}" y="${height - pad}" text-anchor="end" fill="${palette.muted}" font-family="Segoe UI, Arial, sans-serif" font-size="${Math.max(12, Math.round(labelSize * 0.9))}" font-weight="500">${input.scene.durationSeconds}s</text>
</svg>`;

  return sharp(Buffer.from(svg)).png({ compressionLevel: 8 }).toBuffer();
}

function plannedToScene(planned: TextToVideoPlannedScene, assetId: string, index: number): VideoScene {
  return {
    title: planned.title,
    durationSeconds: planned.durationSeconds,
    narration: planned.narration,
    visualDirection: planned.visualDirection,
    presenterMode: "none",
    assetReference: assetId,
    voiceoverAssetReference: "",
    sourceAudioEnabled: false,
    sourceAudioVolume: 0.75,
    sourceStartSeconds: 0,
    sourceEndSeconds: null,
    shortClipPolicy: "loop",
    captionCues: planned.narration
      ? [{
          startSeconds: 0,
          endSeconds: Math.min(planned.durationSeconds, Math.max(2, Math.round(planned.durationSeconds * 0.85))),
          text: planned.narration.slice(0, 180),
        }]
      : [],
    transition: index === 0 ? "cut" : "fade",
  };
}

/**
 * Builds a Text-to-Video storyboard with real PNG scene cards saved into the workspace library,
 * then ready for conventional FFmpeg export. Does not call generative AI.
 */
export async function prepareTextToVideoStoryboard(
  userId: string,
  organizationId: string,
  workspaceId: string,
  input: TextToVideoPlanInput & { projectId?: string },
) {
  const plan = buildTextToVideoPlan(input);
  const scenes: VideoScene[] = [];
  const createdAssetIds: string[] = [];

  for (const [index, planned] of plan.scenes.entries()) {
    const png = await renderTextToVideoSceneCardPng({
      plan,
      scene: planned,
      sceneIndex: index,
      visualStyle: input.visualStyle,
      brandName: input.brandName,
      primaryColor: input.primaryColor,
    });
    const uploaded = await saveVideoAsset(userId, organizationId, workspaceId, {
      bytes: png,
      originalName: `text-to-video-scene-${index + 1}.png`,
      description: `Conventional text-card for Text-to-Video scene ${index + 1}. Not AI-generated motion.`,
      tags: ["text-to-video", "conventional-text-card", `scene-${index + 1}`],
      ...(input.projectId ? { projectId: input.projectId } : {}),
    });
    createdAssetIds.push(uploaded.id);
    scenes.push(plannedToScene(planned, uploaded.id, index));
  }

  return {
    creationMode: plan.creationMode,
    script: plan.script,
    durationSeconds: plan.durationSeconds,
    scenes,
    createdAssetIds,
    assemblyKind: plan.assemblyKind,
    disclaimer: plan.disclaimer,
    width: plan.width,
    height: plan.height,
  };
}
