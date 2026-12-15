import { randomUUID } from "node:crypto";
import type { Prisma } from "@/src/generated/prisma/client";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { withTenantContext } from "@/lib/tenant-context";

const types = new Set(["social-post", "advertisement", "banner", "poster", "flyer", "promotional-graphic"]);
const dimensions: Record<string, [number, number]> = {
  "1:1": [1080, 1080], "4:5": [1080, 1350], "9:16": [1080, 1920],
  "16:9": [1920, 1080], "1.91:1": [1200, 628], "3:2": [1200, 800],
};
const imageMimes = ["image/jpeg", "image/png", "image/webp"];
export type CreativeDesignState = { headline: string; subtitle: string; body: string; cta: string; backgroundColor: string; textColor: string; accentColor: string; layout: string; fontFamily: string; sourceAssetId: string | null; logoAssetId: string | null; textAlignment: string; verticalPosition: string; textScale: number; lineSpacing: number; paddingPercent: number; imageZoom: number; imageOffsetX: number; imageOffsetY: number; imageX: number; imageY: number; imageWidth: number; imageHeight: number; imageLayer: string; textX: number; textY: number; textWidth: number; logoX: number; logoY: number; logoWidth: number; logoLayer: string };
type Brief = { creationMode: string; sourceCreativeId?: string; industry: string; audience: string; language: string; location: string; tone: string; style: string; platform: string };
export type CreativeDesignInput = { title: string; creativeType: string; prompt: string; brief: Brief; aspectRatio: string; brandId?: string | null; sourceAssetIds: string[]; designState: CreativeDesignState };
export type CreativeStyleInput = { name: string; settings: Pick<CreativeDesignState, "backgroundColor" | "textColor" | "accentColor" | "fontFamily" | "layout" | "textAlignment" | "verticalPosition" | "textScale" | "lineSpacing" | "paddingPercent"> };

function cleanText(input: unknown, label: string, max: number, required = false): string {
  if (typeof input !== "string") throw new Error(`${label} must be text.`);
  const value = input.trim();
  if (required && !value) throw new Error(`${label} is required.`);
  if (value.length > max) throw new Error(`${label} must be ${max} characters or fewer.`);
  return value;
}
function color(input: unknown, label: string) {
  const value = cleanText(input, label, 7, true);
  if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`${label} must be a six-digit hex color.`);
  return value.toUpperCase();
}
function boundedNumber(input: unknown, fallback: number, label: string, min: number, max: number) {
  if (input === undefined) return fallback;
  if (typeof input !== "number" || !Number.isFinite(input) || input < min || input > max) throw new Error(`${label} must be between ${min} and ${max}.`);
  return input;
}
export function validateCreativeDesignInput(value: unknown): CreativeDesignInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enter valid creative details.");
  const raw = value as Record<string, unknown>;
  const briefRaw = raw.brief && typeof raw.brief === "object" && !Array.isArray(raw.brief) ? raw.brief as Record<string, unknown> : {};
  const stateRaw = raw.designState && typeof raw.designState === "object" && !Array.isArray(raw.designState) ? raw.designState as Record<string, unknown> : {};
  const sourceAssetIds = Array.isArray(raw.sourceAssetIds) ? [...new Set(raw.sourceAssetIds.map((id) => cleanText(id, "Source asset ID", 36, true)))] : [];
  if (sourceAssetIds.length > 8 || sourceAssetIds.some((id) => !/^[0-9a-f-]{36}$/i.test(id))) throw new Error("Select up to eight valid source images.");
  const creativeType = cleanText(raw.creativeType, "Creative type", 40, true);
  if (!types.has(creativeType)) throw new Error("Choose a supported creative type.");
  const aspectRatio = cleanText(raw.aspectRatio, "Aspect ratio", 16, true);
  if (!dimensions[aspectRatio]) throw new Error("Choose a supported aspect ratio.");
  const paddingPercent = boundedNumber(stateRaw.paddingPercent, 8, "Safe margin", 4, 16);
  const verticalPosition = ["top", "center", "bottom"].includes(String(stateRaw.verticalPosition ?? "bottom")) ? String(stateRaw.verticalPosition ?? "bottom") : "bottom";
  const state: CreativeDesignState = {
    headline: cleanText(stateRaw.headline ?? "", "Headline", 160),
    subtitle: cleanText(stateRaw.subtitle ?? "", "Subtitle", 240),
    body: cleanText(stateRaw.body ?? "", "Body", 500),
    cta: cleanText(stateRaw.cta ?? "", "Call to action", 80),
    backgroundColor: color(stateRaw.backgroundColor ?? "#162033", "Background color"),
    textColor: color(stateRaw.textColor ?? "#FFFFFF", "Text color"),
    accentColor: color(stateRaw.accentColor ?? "#F4B942", "Accent color"),
    layout: cleanText(stateRaw.layout ?? "editorial", "Layout", 24, true),
    fontFamily: ["Arial", "Georgia", "Trebuchet MS", "system-ui"].includes(String(stateRaw.fontFamily ?? "Arial")) ? String(stateRaw.fontFamily ?? "Arial") : "Arial",
    sourceAssetId: stateRaw.sourceAssetId == null ? null : cleanText(stateRaw.sourceAssetId, "Primary image ID", 36, true),
    logoAssetId: stateRaw.logoAssetId == null ? null : cleanText(stateRaw.logoAssetId, "Logo image ID", 36, true),
    textAlignment: ["left", "center", "right"].includes(String(stateRaw.textAlignment ?? "left")) ? String(stateRaw.textAlignment ?? "left") : "left",
    verticalPosition,
    textScale: boundedNumber(stateRaw.textScale, 1, "Text size", 0.7, 1.4),
    lineSpacing: boundedNumber(stateRaw.lineSpacing, 1, "Line spacing", 0.8, 1.6),
    paddingPercent,
    imageZoom: boundedNumber(stateRaw.imageZoom, 1, "Image zoom", 1, 3),
    imageOffsetX: boundedNumber(stateRaw.imageOffsetX, 0, "Image horizontal position", -100, 100),
    imageOffsetY: boundedNumber(stateRaw.imageOffsetY, 0, "Image vertical position", -100, 100),
    imageX: boundedNumber(stateRaw.imageX, 0, "Image left position", 0, 100),
    imageY: boundedNumber(stateRaw.imageY, 0, "Image top position", 0, 100),
    imageWidth: boundedNumber(stateRaw.imageWidth, 100, "Image width", 10, 100),
    imageHeight: boundedNumber(stateRaw.imageHeight, 100, "Image height", 10, 100),
    imageLayer: ["background", "foreground"].includes(String(stateRaw.imageLayer ?? "background")) ? String(stateRaw.imageLayer ?? "background") : "background",
    textX: boundedNumber(stateRaw.textX, paddingPercent, "Text left position", 0, 100),
    textY: boundedNumber(stateRaw.textY, verticalPosition === "top" ? 12 : verticalPosition === "center" ? 36 : 56, "Text top position", 0, 100),
    textWidth: boundedNumber(stateRaw.textWidth, 100 - paddingPercent * 2, "Text width", 20, 100),
    logoX: boundedNumber(stateRaw.logoX, 80, "Logo left position", 0, 100),
    logoY: boundedNumber(stateRaw.logoY, 6, "Logo top position", 0, 100),
    logoWidth: boundedNumber(stateRaw.logoWidth, 16, "Logo width", 4, 40),
    logoLayer: ["above", "below"].includes(String(stateRaw.logoLayer ?? "above")) ? String(stateRaw.logoLayer ?? "above") : "above",
  };
  if (!["editorial", "bold", "split"].includes(state.layout)) throw new Error("Choose a supported composition layout.");
  for (const id of [state.sourceAssetId, state.logoAssetId]) if (id && !sourceAssetIds.includes(id)) throw new Error("Primary and logo images must also be listed as source assets.");
  const creationMode = ["text-to-image", "image-to-image", "reference-to-design", "product-marketing", "creative-to-creative"].includes(String(briefRaw.creationMode ?? "text-to-image")) ? String(briefRaw.creationMode ?? "text-to-image") : "text-to-image";
  const sourceCreativeId = briefRaw.sourceCreativeId == null || briefRaw.sourceCreativeId === "" ? undefined : cleanText(briefRaw.sourceCreativeId, "Source creative ID", 36, true);
  if (sourceCreativeId && !/^[0-9a-f-]{36}$/i.test(sourceCreativeId)) throw new Error("Choose a saved creative from this workspace.");
  if (creationMode === "creative-to-creative" && !sourceCreativeId) throw new Error("Choose a saved creative with an image output as the source.");
  const brief: Brief = {
    creationMode,
    ...(sourceCreativeId ? { sourceCreativeId } : {}),
    industry: cleanText(briefRaw.industry ?? "General Business", "Industry", 100),
    audience: cleanText(briefRaw.audience ?? "", "Audience", 240),
    language: cleanText(briefRaw.language ?? "English", "Language", 80),
    location: cleanText(briefRaw.location ?? "", "Location", 120),
    tone: cleanText(briefRaw.tone ?? "Professional", "Tone", 80),
    style: cleanText(briefRaw.style ?? "Editorial", "Style", 80),
    platform: cleanText(briefRaw.platform ?? "Universal", "Platform", 80),
  };
  return {
    title: cleanText(raw.title, "Title", 120, true),
    creativeType,
    prompt: cleanText(raw.prompt, "Creative brief", 4000, true),
    brief,
    aspectRatio,
    brandId: raw.brandId == null || raw.brandId === "" ? null : cleanText(raw.brandId, "Brand ID", 36, true),
    sourceAssetIds,
    designState: state,
  };
}

export function validateCreativeStyle(value: unknown): CreativeStyleInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enter a valid reusable brand style.");
  const raw = value as Record<string, unknown>;
  const candidate = validateCreativeDesignInput({ title: "Style preview", creativeType: "social-post", prompt: "Reusable visual brand settings", aspectRatio: "1:1", sourceAssetIds: [], designState: raw.settings ?? {} });
  return {
    name: cleanText(raw.name, "Style name", 80, true),
    settings: {
      backgroundColor: candidate.designState.backgroundColor,
      textColor: candidate.designState.textColor,
      accentColor: candidate.designState.accentColor,
      fontFamily: candidate.designState.fontFamily,
      layout: candidate.designState.layout,
      textAlignment: candidate.designState.textAlignment,
      verticalPosition: candidate.designState.verticalPosition,
      textScale: candidate.designState.textScale,
      lineSpacing: candidate.designState.lineSpacing,
      paddingPercent: candidate.designState.paddingPercent,
    },
  };
}

async function validateReferences(tx: Prisma.TransactionClient, organizationId: string, workspaceId: string, input: CreativeDesignInput) {
  if (input.brandId) {
    const brand = await tx.brand.findFirst({ where: { id: input.brandId, organizationId, workspaceId }, select: { id: true } });
    if (!brand) throw new Error("The selected brand was not found in this workspace.");
  }
  if (input.sourceAssetIds.length) {
    const assets = await tx.videoAsset.findMany({ where: { id: { in: input.sourceAssetIds }, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: { in: imageMimes } }, select: { id: true } });
    if (assets.length !== input.sourceAssetIds.length) throw new Error("One or more selected images are unavailable in this workspace.");
  }
  if (input.brief.sourceCreativeId) {
    const source = await tx.creativeDesign.findFirst({ where: { id: input.brief.sourceCreativeId, organizationId, workspaceId }, select: { id: true, outputAssetIds: true } });
    if (!source || source.outputAssetIds.length === 0) throw new Error("The source creative must belong to this workspace and have a saved image output.");
    if (input.brief.creationMode === "creative-to-creative" && (!input.designState.sourceAssetId || !source.outputAssetIds.includes(input.designState.sourceAssetId))) throw new Error("Choose an image output saved by the selected source creative.");
  }
}
async function syncUsage(tx: Prisma.TransactionClient, userId: string, organizationId: string, workspaceId: string, designId: string, assetIds: string[]) {
  const current = await tx.assetUsage.findMany({ where: { organizationId, workspaceId, studio: "CREATIVE", recordId: designId }, select: { id: true, assetId: true } });
  const keep = new Set(assetIds);
  await tx.assetUsage.deleteMany({ where: { id: { in: current.filter((usage) => !keep.has(usage.assetId)).map((usage) => usage.id) } } });
  for (const assetId of assetIds) {
    await tx.assetUsage.upsert({
      where: { organizationId_workspaceId_assetId_studio_recordId: { organizationId, workspaceId, assetId, studio: "CREATIVE", recordId: designId } },
      create: { id: randomUUID(), organizationId, workspaceId, assetId, studio: "CREATIVE", recordId: designId, createdByUserId: userId },
      update: {},
    });
  }
}
function data(input: CreativeDesignInput, ids: { organizationId: string; workspaceId: string; createdByUserId: string }) {
  const [width, height] = dimensions[input.aspectRatio]!;
  return { ...ids, title: input.title, creativeType: input.creativeType, prompt: input.prompt, brief: input.brief as unknown as Prisma.InputJsonValue, aspectRatio: input.aspectRatio, width, height, brandId: input.brandId, sourceAssetIds: input.sourceAssetIds, designState: input.designState as unknown as Prisma.InputJsonValue };
}

export async function listCreativeDesigns(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.creativeDesign.findMany({ where: { organizationId, workspaceId }, orderBy: { updatedAt: "desc" } });
  });
}
export async function listCreativeBrandStyles(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.creativeBrandStyle.findMany({ where: { organizationId, workspaceId }, orderBy: { updatedAt: "desc" } });
  });
}
export async function createCreativeBrandStyle(userId: string, organizationId: string, workspaceId: string, value: unknown) {
  const style = validateCreativeStyle(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.creativeBrandStyle.create({ data: { id: randomUUID(), organizationId, workspaceId, name: style.name, settings: style.settings as unknown as Prisma.InputJsonValue, createdByUserId: userId } });
  });
}
export async function deleteCreativeBrandStyle(userId: string, organizationId: string, workspaceId: string, styleId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const result = await tx.creativeBrandStyle.deleteMany({ where: { id: styleId, organizationId, workspaceId } });
    if (!result.count) throw new Error("Reusable style not found in this workspace.");
    return { deleted: true };
  });
}
export async function createCreativeDesign(userId: string, organizationId: string, workspaceId: string, value: unknown) {
  const input = validateCreativeDesignInput(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await validateReferences(tx, organizationId, workspaceId, input);
    const design = await tx.creativeDesign.create({ data: { id: randomUUID(), ...data(input, { organizationId, workspaceId, createdByUserId: userId }), outputAssetIds: [] } });
    await syncUsage(tx, userId, organizationId, workspaceId, design.id, input.sourceAssetIds);
    return design;
  });
}
export async function updateCreativeDesign(userId: string, organizationId: string, workspaceId: string, designId: string, value: unknown) {
  const input = validateCreativeDesignInput(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await validateReferences(tx, organizationId, workspaceId, input);
    const existing = await tx.creativeDesign.findFirst({ where: { id: designId, organizationId, workspaceId } });
    if (!existing) throw new Error("Creative not found in this workspace.");
    const design = await tx.creativeDesign.update({ where: { id: designId }, data: { ...data(input, { organizationId, workspaceId, createdByUserId: existing.createdByUserId }), outputAssetIds: existing.outputAssetIds } });
    await syncUsage(tx, userId, organizationId, workspaceId, design.id, [...new Set([...input.sourceAssetIds, ...existing.outputAssetIds])]);
    return design;
  });
}
export async function addCreativeOutputAsset(userId: string, organizationId: string, workspaceId: string, designId: string, assetId: string, providerId?: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await tx.$queryRaw`SELECT id FROM creative_designs WHERE id = ${designId}::uuid AND organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid FOR UPDATE`;
    const design = await tx.creativeDesign.findFirst({ where: { id: designId, organizationId, workspaceId } });
    const asset = await tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: { in: imageMimes } }, select: { id: true } });
    if (!design || !asset) throw new Error("Creative or exported image was not found in this workspace.");
    const outputs = [...new Set([...design.outputAssetIds, assetId])];
    const updated = await tx.creativeDesign.update({ where: { id: designId }, data: { outputAssetIds: outputs, ...(providerId ? { generationProviderId: providerId } : {}) } });
    await syncUsage(tx, userId, organizationId, workspaceId, designId, [...new Set([...design.sourceAssetIds, ...outputs])]);
    return updated;
  });
}
const generationModeDescriptions: Record<string, string> = {
  "text-to-image": "Create a new visual from the text brief.",
  "image-to-image": "Transform the supplied source image while preserving its relevant subject.",
  "reference-to-design": "Use the supplied image only as a visual reference for a new original design.",
  "product-marketing": "Use the supplied product image as the hero subject; do not alter product identity or invent product details.",
  "creative-to-creative": "Use the selected saved creative image as a starting point for a distinct new direction. Preserve its factual message while changing the visual treatment as requested.",
};
function generationPrompt(design: { prompt: string; creativeType: string; brief: Prisma.JsonValue }) {
  const brief = design.brief as { creationMode?: string; industry?: string; audience?: string; language?: string; location?: string; tone?: string; style?: string; platform?: string };
  return [design.prompt, `Creation mode: ${generationModeDescriptions[brief.creationMode ?? ""] ?? generationModeDescriptions["text-to-image"]}`, `Creative type: ${design.creativeType}.`, `Industry: ${brief.industry ?? "General Business"}. Audience: ${brief.audience || "general business audience"}.`, `Language: ${brief.language ?? "English"}. Location: ${brief.location || "unspecified"}. Tone: ${brief.tone ?? "Professional"}. Style: ${brief.style ?? "Editorial"}. Platform: ${brief.platform ?? "Universal"}.`, "Create an original polished marketing image. Avoid rendering readable text; leave intentional negative space for separately editable typography. Do not invent factual product claims or imitate a real photograph when the requested style is illustrative."].join(" ");
}
export async function createCreativeImageGenerationJob(userId: string, organizationId: string, workspaceId: string, designId: string, variations: number, idempotencyKey: string, supportsImageToImage: boolean) {
  if (!Number.isInteger(variations) || variations < 1 || variations > 4) throw new Error("Choose between one and four image variations.");
  if (!/^[0-9a-f-]{36}$/i.test(idempotencyKey)) throw new Error("A valid generation request key is required.");
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const existing = await tx.imageGenerationJob.findUnique({ where: { organizationId_workspaceId_idempotencyKey: { organizationId, workspaceId, idempotencyKey } } });
    if (existing) {
      if (existing.creativeDesignId !== designId || existing.variationCount !== variations) throw new Error("That request key was already used for a different generation request.");
      return existing;
    }
    const design = await tx.creativeDesign.findFirst({ where: { id: designId, organizationId, workspaceId } });
    if (!design) throw new Error("Creative not found in this workspace.");
    const brief = design.brief as { creationMode?: string };
    const mode = brief.creationMode ?? "text-to-image";
    if (!(mode in generationModeDescriptions)) throw new Error("This creative uses an unsupported generation mode.");
    if (mode !== "text-to-image" && !supportsImageToImage) throw new Error("The configured local workflow does not support reference-image generation.");
    const designState = design.designState as unknown as CreativeDesignState;
    const sourceAssetId = designState.sourceAssetId;
    if (mode !== "text-to-image" && !sourceAssetId) throw new Error("Choose a source image for this generation mode.");
    if (sourceAssetId && !design.sourceAssetIds.includes(sourceAssetId)) throw new Error("The selected source image is unavailable.");
    if (sourceAssetId) {
      const source = await tx.videoAsset.findFirst({ where: { id: sourceAssetId, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: { in: imageMimes } }, select: { id: true } });
      if (!source) throw new Error("The selected source image is unavailable in this workspace.");
    }
    return tx.imageGenerationJob.create({ data: {
      id: randomUUID(), organizationId, workspaceId, creativeDesignId: design.id, requestedByUserId: userId,
      idempotencyKey, providerId: "local-comfyui", mode, prompt: generationPrompt(design), sourceAssetId,
      width: design.width, height: design.height, variationCount: variations,
    } });
  });
}
export async function getCreativeImageGenerationJob(userId: string, organizationId: string, workspaceId: string, jobId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    let job = await tx.imageGenerationJob.findFirst({ where: { id: jobId, organizationId, workspaceId }, select: { id: true, creativeDesignId: true, providerId: true, mode: true, width: true, height: true, variationCount: true, completedCount: true, outputAssetIds: true, status: true, progress: true, attemptCount: true, maxAttempts: true, errorSummary: true, nextAttemptAt: true, workerLeaseExpiresAt: true, startedAt: true, finishedAt: true, createdAt: true, updatedAt: true } });
    if (!job) throw new Error("Image generation job not found in this workspace.");
    if (job.status === "PROCESSING" && job.workerLeaseExpiresAt && job.workerLeaseExpiresAt <= new Date()) {
      await tx.imageGenerationJob.updateMany({ where: { id: job.id, organizationId, workspaceId, status: "PROCESSING", workerLeaseExpiresAt: { lte: new Date() } }, data: { status: "FAILED", errorSummary: "A generation worker stopped before finishing. Retry can resume completed images.", workerLeaseToken: null, workerLeaseExpiresAt: null, finishedAt: new Date() } });
      job = await tx.imageGenerationJob.findFirst({ where: { id: jobId, organizationId, workspaceId }, select: { id: true, creativeDesignId: true, providerId: true, mode: true, width: true, height: true, variationCount: true, completedCount: true, outputAssetIds: true, status: true, progress: true, attemptCount: true, maxAttempts: true, errorSummary: true, nextAttemptAt: true, workerLeaseExpiresAt: true, startedAt: true, finishedAt: true, createdAt: true, updatedAt: true } });
    }
    if (!job) throw new Error("Image generation job not found in this workspace.");
    return job;
  });
}
export async function getCreativeImageGenerationInputs(userId: string, organizationId: string, workspaceId: string, jobId: string, leaseToken: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const job = await tx.imageGenerationJob.findFirst({ where: { id: jobId, organizationId, workspaceId, requestedByUserId: userId, status: "PROCESSING", workerLeaseToken: leaseToken } });
    if (!job) throw new Error("Image generation job is unavailable to this workspace member.");
    const design = await tx.creativeDesign.findFirst({ where: { id: job.creativeDesignId, organizationId, workspaceId } });
    if (!design) throw new Error("The source creative is no longer available.");
    const sourceAsset = job.sourceAssetId ? await tx.videoAsset.findFirst({ where: { id: job.sourceAssetId, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: { in: imageMimes } }, select: { id: true, originalName: true, mimeType: true } }) : null;
    if (job.sourceAssetId && !sourceAsset) throw new Error("The selected source image is no longer available.");
    return { job, design, sourceAsset };
  });
}
export async function claimCreativeImageGenerationJob(userId: string, organizationId: string, workspaceId: string, jobId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const leaseToken = randomUUID();
    const claimed = await tx.imageGenerationJob.updateMany({ where: { id: jobId, organizationId, workspaceId, requestedByUserId: userId, status: "QUEUED", attemptCount: { lt: 3 } }, data: { status: "PROCESSING", attemptCount: { increment: 1 }, progress: 0, errorSummary: null, nextAttemptAt: null, startedAt: new Date(), finishedAt: null, workerLeaseToken: leaseToken, workerLeaseExpiresAt: new Date(Date.now() + 5 * 60_000) } });
    return claimed.count ? leaseToken : null;
  });
}
export async function renewCreativeImageGenerationLease(userId: string, organizationId: string, workspaceId: string, jobId: string, leaseToken: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const renewed = await tx.imageGenerationJob.updateMany({ where: { id: jobId, organizationId, workspaceId, requestedByUserId: userId, status: "PROCESSING", workerLeaseToken: leaseToken }, data: { workerLeaseExpiresAt: new Date(Date.now() + 5 * 60_000) } });
    if (!renewed.count) throw new Error("Image generation lease is no longer active.");
  });
}
export async function updateCreativeImageGenerationJob(userId: string, organizationId: string, workspaceId: string, jobId: string, leaseToken: string, input: { progress?: number; completedCount?: number; outputAssetId?: string; status?: "SUCCEEDED" | "FAILED"; errorSummary?: string | null }) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const job = await tx.imageGenerationJob.findFirst({ where: { id: jobId, organizationId, workspaceId, requestedByUserId: userId, status: "PROCESSING", workerLeaseToken: leaseToken } });
    if (!job) throw new Error("Image generation job is no longer processing.");
    if (input.outputAssetId) {
      const asset = await tx.videoAsset.findFirst({ where: { id: input.outputAssetId, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: "image/png" }, select: { id: true } });
      if (!asset) throw new Error("Generated output was not saved as a valid workspace image.");
      const design = await tx.creativeDesign.findFirst({ where: { id: job.creativeDesignId, organizationId, workspaceId } });
      if (!design) throw new Error("The source creative is no longer available.");
      const outputAssetIds = [...new Set([...job.outputAssetIds, asset.id])];
      await tx.creativeDesign.update({ where: { id: design.id }, data: { outputAssetIds, generationProviderId: job.providerId } });
      await syncUsage(tx, userId, organizationId, workspaceId, design.id, [...new Set([...design.sourceAssetIds, ...outputAssetIds])]);
      input.completedCount = Math.min(job.variationCount, job.completedCount + 1);
      input.progress = Math.min(99, Math.floor(input.completedCount / job.variationCount * 100));
    }
    const outputAssetIds = input.outputAssetId ? [...new Set([...job.outputAssetIds, input.outputAssetId])] : job.outputAssetIds;
    const completed = input.completedCount ?? job.completedCount;
    const status = input.status ?? (completed >= job.variationCount ? "SUCCEEDED" : "PROCESSING");
    return tx.imageGenerationJob.update({ where: { id: job.id }, data: {
      outputAssetIds, completedCount: completed, progress: status === "SUCCEEDED" ? 100 : Math.max(job.progress, Math.min(99, input.progress ?? job.progress)),
      status, errorSummary: input.errorSummary ?? null, workerLeaseToken: status === "PROCESSING" ? leaseToken : null, workerLeaseExpiresAt: status === "PROCESSING" ? new Date(Date.now() + 5 * 60_000) : null,
      ...(status === "SUCCEEDED" || status === "FAILED" ? { finishedAt: new Date() } : {}),
    } });
  });
}
export async function retryCreativeImageGenerationJob(userId: string, organizationId: string, workspaceId: string, jobId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const job = await tx.imageGenerationJob.findFirst({ where: { id: jobId, organizationId, workspaceId, requestedByUserId: userId } });
    if (!job) throw new Error("Image generation job not found in this workspace.");
    const expiredProcessingLease = job.status === "PROCESSING" && Boolean(job.workerLeaseExpiresAt && job.workerLeaseExpiresAt <= new Date());
    if ((job.status !== "FAILED" && !expiredProcessingLease) || job.attemptCount >= job.maxAttempts) throw new Error("This image generation job cannot be retried.");
    return tx.imageGenerationJob.update({ where: { id: job.id }, data: { status: "QUEUED", progress: 0, errorSummary: expiredProcessingLease ? "A previous worker stopped. The job can resume from completed outputs." : null, nextAttemptAt: null, finishedAt: null, workerLeaseToken: null, workerLeaseExpiresAt: null } });
  });
}
export async function getCreativeDesignForGeneration(userId: string, organizationId: string, workspaceId: string, designId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const design = await tx.creativeDesign.findFirst({ where: { id: designId, organizationId, workspaceId } });
    if (!design) throw new Error("Creative not found in this workspace.");
    const sourceId = (design.designState as unknown as CreativeDesignState).sourceAssetId;
    const sourceAsset = sourceId ? await tx.videoAsset.findFirst({ where: { id: sourceId, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: { in: imageMimes } }, select: { id: true, originalName: true, mimeType: true } }) : null;
    if (sourceId && !sourceAsset) throw new Error("The selected source image is no longer available.");
    return { design, sourceAsset };
  });
}
export async function getCreativeDesignForRendering(userId: string, organizationId: string, workspaceId: string, designId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const design = await tx.creativeDesign.findFirst({ where: { id: designId, organizationId, workspaceId } });
    if (!design) throw new Error("Creative not found in this workspace.");
    const normalized = validateCreativeDesignInput({ title: design.title, creativeType: design.creativeType, prompt: design.prompt, brief: design.brief, aspectRatio: design.aspectRatio, brandId: design.brandId, sourceAssetIds: design.sourceAssetIds, designState: design.designState });
    const state = normalized.designState;
    const sourceId = state.sourceAssetId;
    if (sourceId && !design.sourceAssetIds.includes(sourceId)) throw new Error("The selected source image is unavailable.");
    const logoId = state.logoAssetId;
    if (logoId && !design.sourceAssetIds.includes(logoId)) throw new Error("The selected logo is unavailable.");
    return { ...design, designState: state, brief: normalized.brief };
  });
}
export async function duplicateCreativeDesign(userId: string, organizationId: string, workspaceId: string, designId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const original = await tx.creativeDesign.findFirst({ where: { id: designId, organizationId, workspaceId } });
    if (!original) throw new Error("Creative not found in this workspace.");
    const duplicateId = randomUUID();
    const duplicate = await tx.creativeDesign.create({ data: { ...original, id: duplicateId, title: `${original.title} copy`, createdByUserId: userId, createdAt: new Date(), updatedAt: new Date(), brief: original.brief as Prisma.InputJsonValue, designState: original.designState as Prisma.InputJsonValue } });
    await syncUsage(tx, userId, organizationId, workspaceId, duplicateId, [...new Set([...duplicate.sourceAssetIds, ...duplicate.outputAssetIds])]);
    return duplicate;
  });
}
export async function createCreativeLayoutVariations(userId: string, organizationId: string, workspaceId: string, designId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await tx.$queryRaw`SELECT id FROM creative_designs WHERE id = ${designId}::uuid AND organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid FOR UPDATE`;
    const source = await tx.creativeDesign.findFirst({ where: { id: designId, organizationId, workspaceId } });
    if (!source) throw new Error("Creative not found in this workspace.");
    const original = source.designState as unknown as CreativeDesignState;
    const variants = [
      { name: "Editorial", layout: "editorial", textAlignment: "left", verticalPosition: "bottom", accentColor: original.accentColor },
      { name: "Centered", layout: "editorial", textAlignment: "center", verticalPosition: "center", accentColor: original.accentColor },
      { name: "Bold", layout: "bold", textAlignment: "right", verticalPosition: "bottom", accentColor: "#E9A93A" },
    ] as const;
    const created = [];
    for (const variant of variants) {
      const input = validateCreativeDesignInput({
        title: `${source.title} · ${variant.name}`.slice(0, 120), creativeType: source.creativeType, prompt: source.prompt,
        brief: source.brief, aspectRatio: source.aspectRatio, brandId: source.brandId, sourceAssetIds: source.sourceAssetIds,
        designState: { ...original, ...variant },
      });
      await validateReferences(tx, organizationId, workspaceId, input);
      const design = await tx.creativeDesign.create({ data: { id: randomUUID(), ...data(input, { organizationId, workspaceId, createdByUserId: userId }), outputAssetIds: [] } });
      await syncUsage(tx, userId, organizationId, workspaceId, design.id, input.sourceAssetIds);
      created.push(design);
    }
    return created;
  });
}
export async function deleteCreativeDesign(userId: string, organizationId: string, workspaceId: string, designId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const dependents = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM creative_designs WHERE organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid AND brief ->> 'sourceCreativeId' = ${designId}::text LIMIT 1`;
    if (dependents.length) throw new Error("This creative is used as the source for another creative. Delete or update those derived creatives first.");
    const result = await tx.creativeDesign.deleteMany({ where: { id: designId, organizationId, workspaceId } });
    if (!result.count) throw new Error("Creative not found in this workspace.");
    await tx.assetUsage.deleteMany({ where: { organizationId, workspaceId, studio: "CREATIVE", recordId: designId } });
    return { deleted: true };
  });
}
