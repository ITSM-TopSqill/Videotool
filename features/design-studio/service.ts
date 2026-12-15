import { randomUUID } from "node:crypto";
import type { Prisma } from "@/src/generated/prisma/client";
import { withTenantContext } from "@/lib/tenant-context";
import { assertContextRecords, assertWorkspaceMember, optionalRecordId } from "@/features/content-drafts/service";
import { getWorkspaceAssetContent } from "@/features/assets/workspace-assets";
import { extractDocxParagraphs } from "@/features/assets/office-archive-validation";

export type DesignPage = { heading: string; body: string; highlight: string; imageAssetIds: string[] };
export type DesignDocumentInput = { title: string; format: string; theme: string; pages: DesignPage[]; brandId: string | null; sourceAssetIds?: string[] };
type ValidatedDesignDocument = Omit<DesignDocumentInput, "sourceAssetIds"> & { sourceAssetIds: string[] };
const formats = new Set(["Brochure", "Social carousel", "Presentation"]);
const themes = new Set(["editorial", "modern", "warm"]);

function text(value: unknown, field: string, maxLength: number) {
  if (typeof value !== "string") throw new Error(`${field} is required.`);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) throw new Error(`${field} must be between 1 and ${maxLength} characters.`);
  return normalized;
}

export function validateDesignDocument(value: unknown): ValidatedDesignDocument {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Enter valid design document details.");
  const input = value as Record<string, unknown>;
  const title = text(input.title, "Title", 120);
  if (typeof input.format !== "string" || !formats.has(input.format)) throw new Error("Choose a supported document format.");
  const theme = typeof input.theme === "string" && themes.has(input.theme) ? input.theme : "editorial";
  if (!Array.isArray(input.pages) || input.pages.length < 1 || input.pages.length > 12) throw new Error("A document must contain between 1 and 12 pages.");
  const pages = input.pages.map((page, index) => {
    if (typeof page !== "object" || page === null || Array.isArray(page)) throw new Error(`Page ${index + 1} is invalid.`);
    const fields = page as Record<string, unknown>;
    if (fields.body !== undefined && typeof fields.body !== "string") throw new Error(`Page ${index + 1} body must be text.`);
    if (fields.highlight !== undefined && typeof fields.highlight !== "string") throw new Error(`Page ${index + 1} highlight must be text.`);
    const body = typeof fields.body === "string" ? fields.body.trim() : "";
    const highlight = typeof fields.highlight === "string" ? fields.highlight.trim() : "";
    if (body.length > 5000) throw new Error(`Page ${index + 1} body cannot exceed 5000 characters.`);
    if (highlight.length > 300) throw new Error(`Page ${index + 1} highlight cannot exceed 300 characters.`);
    const imageAssetIds = fields.imageAssetIds === undefined ? [] : Array.isArray(fields.imageAssetIds) ? [...new Set(fields.imageAssetIds)] : null;
    if (!imageAssetIds || imageAssetIds.length > 4 || imageAssetIds.some((id) => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))) throw new Error(`Page ${index + 1} can use up to four valid workspace images.`);
    return {
      heading: text(fields.heading, `Page ${index + 1} heading`, 160),
      body,
      highlight,
      imageAssetIds: imageAssetIds as string[],
    };
  });
  const sourceAssetIds = input.sourceAssetIds === undefined ? [] : Array.isArray(input.sourceAssetIds) ? [...new Set(input.sourceAssetIds)] : null;
  if (!sourceAssetIds || sourceAssetIds.length > 8 || sourceAssetIds.some((id) => typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))) throw new Error("Choose up to eight valid source documents from this workspace.");
  return { title, format: input.format, theme, pages, brandId: optionalRecordId(input.brandId, "Brand"), sourceAssetIds: sourceAssetIds as string[] };
}

function jsonPages(pages: DesignPage[]): Prisma.InputJsonValue {
  return pages.map((page) => ({ heading: page.heading, body: page.body, highlight: page.highlight, imageAssetIds: page.imageAssetIds }));
}

function usageStudio(format: string) { return format === "Presentation" ? "PRESENTATION" : format === "Brochure" ? "BROCHURE" : "CREATIVE"; }
async function validatePageAssets(tx: Prisma.TransactionClient, organizationId: string, workspaceId: string, pages: DesignPage[]) {
  const ids = [...new Set(pages.flatMap((page) => page.imageAssetIds))];
  if (!ids.length) return;
  const assets = await tx.videoAsset.findMany({ where: { id: { in: ids }, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: { startsWith: "image/" } }, select: { id: true } });
  if (assets.length !== ids.length) throw new Error("One or more page images are unavailable in this workspace.");
}
async function validateSourceDocuments(tx: Prisma.TransactionClient, organizationId: string, workspaceId: string, ids: string[]) {
  if (!ids.length) return;
  const assets = await tx.videoAsset.findMany({ where: { id: { in: ids }, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }, select: { id: true } });
  if (assets.length !== ids.length) throw new Error("One or more source DOCX files are unavailable in this workspace.");
}
async function syncPageAssetUsages(tx: Prisma.TransactionClient, userId: string, organizationId: string, workspaceId: string, documentId: string, format: string, pages: DesignPage[]) {
  const studio = usageStudio(format); const ids = [...new Set(pages.flatMap((page) => page.imageAssetIds))];
  const existing = await tx.assetUsage.findMany({ where: { organizationId, workspaceId, studio: { in: ["BROCHURE", "PRESENTATION", "CREATIVE"] }, recordId: documentId } });
  await tx.assetUsage.deleteMany({
    where: { id: { in: existing.filter((item) => item.studio !== studio || !ids.includes(item.assetId)).map((item) => item.id) } },
  });
  for (const assetId of ids) await tx.assetUsage.upsert({
    where: { organizationId_workspaceId_assetId_studio_recordId: { organizationId, workspaceId, assetId, studio, recordId: documentId } },
    create: { id: randomUUID(), organizationId, workspaceId, assetId, studio, recordId: documentId, createdByUserId: userId },
    update: {},
  });
}
async function syncSourceAssetUsages(tx: Prisma.TransactionClient, userId: string, organizationId: string, workspaceId: string, documentId: string, ids: string[]) {
  const existing = await tx.assetUsage.findMany({ where: { organizationId, workspaceId, studio: "BROCHURE_SOURCE", recordId: documentId }, select: { id: true, assetId: true } });
  await tx.assetUsage.deleteMany({ where: { id: { in: existing.filter((usage) => !ids.includes(usage.assetId)).map((usage) => usage.id) } } });
  for (const assetId of ids) await tx.assetUsage.upsert({
    where: { organizationId_workspaceId_assetId_studio_recordId: { organizationId, workspaceId, assetId, studio: "BROCHURE_SOURCE", recordId: documentId } },
    create: { id: randomUUID(), organizationId, workspaceId, assetId, studio: "BROCHURE_SOURCE", recordId: documentId, createdByUserId: userId },
    update: {},
  });
}

export async function listDesignDocuments(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.designDocument.findMany({ where: { organizationId, workspaceId }, orderBy: { updatedAt: "desc" } });
  });
}

export async function getDesignDocumentForExport(userId: string, organizationId: string, workspaceId: string, documentId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const document = await tx.designDocument.findFirst({ where: { id: documentId, organizationId, workspaceId } });
    if (!document) throw new Error("Design document not found in this workspace.");
    const validated = validateDesignDocument({
      title: document.title,
      format: document.format,
      theme: document.theme,
      brandId: document.brandId,
      sourceAssetIds: document.sourceAssetIds,
      pages: document.pages,
    });
    await validatePageAssets(tx, organizationId, workspaceId, validated.pages);
    await validateSourceDocuments(tx, organizationId, workspaceId, validated.sourceAssetIds);
    return validated;
  });
}

export async function createDesignDocument(userId: string, organizationId: string, workspaceId: string, value: unknown) {
  const document = validateDesignDocument(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await assertContextRecords(tx, organizationId, workspaceId, { projectId: null, brandId: document.brandId });
    await validatePageAssets(tx, organizationId, workspaceId, document.pages);
    await validateSourceDocuments(tx, organizationId, workspaceId, document.sourceAssetIds);
    const saved = await tx.designDocument.create({ data: { id: randomUUID(), organizationId, workspaceId, ...document, pages: jsonPages(document.pages) } });
    await syncPageAssetUsages(tx, userId, organizationId, workspaceId, saved.id, document.format, document.pages);
    await syncSourceAssetUsages(tx, userId, organizationId, workspaceId, saved.id, document.sourceAssetIds);
    return saved;
  });
}

export async function updateDesignDocument(userId: string, organizationId: string, workspaceId: string, documentId: string, value: unknown) {
  const document = validateDesignDocument(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await assertContextRecords(tx, organizationId, workspaceId, { projectId: null, brandId: document.brandId });
    await validatePageAssets(tx, organizationId, workspaceId, document.pages);
    await validateSourceDocuments(tx, organizationId, workspaceId, document.sourceAssetIds);
    const update = await tx.designDocument.updateMany({ where: { id: documentId, organizationId, workspaceId }, data: { ...document, pages: jsonPages(document.pages) } });
    if (!update.count) throw new Error("Design document not found in this workspace.");
    await syncPageAssetUsages(tx, userId, organizationId, workspaceId, documentId, document.format, document.pages);
    await syncSourceAssetUsages(tx, userId, organizationId, workspaceId, documentId, document.sourceAssetIds);
    return tx.designDocument.findUnique({ where: { id: documentId } });
  });
}

export async function deleteDesignDocument(userId: string, organizationId: string, workspaceId: string, documentId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const document = await tx.designDocument.findFirst({ where: { id: documentId, organizationId, workspaceId }, select: { format: true } });
    if (!document) throw new Error("Design document not found in this workspace.");
    const result = await tx.designDocument.deleteMany({ where: { id: documentId, organizationId, workspaceId } });
    if (!result.count) throw new Error("Design document not found in this workspace.");
    await tx.assetUsage.deleteMany({ where: { organizationId, workspaceId, studio: { in: [usageStudio(document.format), "BROCHURE_SOURCE"] }, recordId: documentId } });
    return { deleted: true };
  });
}

export async function duplicateDesignDocument(userId: string, organizationId: string, workspaceId: string, documentId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const source = await tx.designDocument.findFirst({ where: { id: documentId, organizationId, workspaceId } });
    if (!source) throw new Error("Design document not found in this workspace.");
    const duplicate = await tx.designDocument.create({
      data: {
        id: randomUUID(), organizationId, workspaceId, brandId: source.brandId,
        title: `${source.title} copy`.slice(0, 120), format: source.format, theme: source.theme, pages: source.pages as Prisma.InputJsonValue,
        sourceAssetIds: source.sourceAssetIds,
      },
    });
    const validated = validateDesignDocument({ title: source.title, format: source.format, theme: source.theme, brandId: source.brandId, sourceAssetIds: source.sourceAssetIds, pages: source.pages });
    await validateSourceDocuments(tx, organizationId, workspaceId, validated.sourceAssetIds);
    const pages = validated.pages;
    await syncPageAssetUsages(tx, userId, organizationId, workspaceId, duplicate.id, source.format, pages);
    await syncSourceAssetUsages(tx, userId, organizationId, workspaceId, duplicate.id, validated.sourceAssetIds);
    return duplicate;
  });
}

export async function importDocxAsBrochure(userId: string, organizationId: string, workspaceId: string, assetId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(assetId)) throw new Error("Choose a valid workspace DOCX file.");
  const { asset, bytes } = await getWorkspaceAssetContent(userId, organizationId, workspaceId, assetId);
  if (asset.mimeType !== "application/vnd.openxmlformats-officedocument.wordprocessingml.document") throw new Error("Only validated DOCX documents can be imported into a brochure today. PDF and PPTX extraction are not supported.");
  if (bytes.length > 20 * 1024 * 1024) throw new Error("DOCX brochure import is limited to 20 MB.");
  const extracted = extractDocxParagraphs(bytes);
  const paragraphs = extracted.flatMap((paragraph) => {
    const pieces: string[] = []; let remaining = paragraph;
    while (remaining.length > 4_600) {
      let boundary = remaining.lastIndexOf(" ", 4_600);
      if (boundary < 1_000) boundary = 4_600;
      pieces.push(remaining.slice(0, boundary)); remaining = remaining.slice(boundary).trimStart();
    }
    if (remaining) pieces.push(remaining);
    return pieces;
  });
  const groups: string[][] = []; let current: string[] = []; let currentLength = 0;
  for (const paragraph of paragraphs) {
    if (current.length && (current.length >= 8 || currentLength + paragraph.length > 4_700)) { groups.push(current); current = []; currentLength = 0; }
    current.push(paragraph); currentLength += paragraph.length;
  }
  if (current.length) groups.push(current);
  if (!groups.length || groups.length > 12) throw new Error("This DOCX is too long to fit the 12-page editable brochure limit. Shorten the document and try again.");
  const pages = groups.map((group, index) => {
    const heading = group[0]!.slice(0, 160).trim() || `Imported section ${index + 1}`;
    return { heading, body: group.join("\n\n").slice(0, 4_900), highlight: "", imageAssetIds: [] as string[] };
  });
  const title = asset.originalName.replace(/\.docx$/i, "").slice(0, 110).trim() || "Imported brochure";
  return createDesignDocument(userId, organizationId, workspaceId, { title, format: "Brochure", theme: "editorial", pages, brandId: null, sourceAssetIds: [asset.id] });
}
