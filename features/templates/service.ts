import { randomUUID } from "node:crypto";
import type { Prisma } from "@/src/generated/prisma/client";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { validateCreativeDesignInput } from "@/features/creative-studio/service";
import { validateDesignDocument } from "@/features/design-studio/service";
import { withTenantContext } from "@/lib/tenant-context";

type TemplateKind = "CREATIVE" | "DOCUMENT";
const imageMimes = ["image/jpeg", "image/png", "image/webp"];

function validate(value: unknown): { name: string; kind: TemplateKind; format: string; content: unknown; assetIds: string[]; brandId: string | null } {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Enter valid template details.");
  const raw = value as Record<string, unknown>;
  if (typeof raw.name !== "string" || !raw.name.trim() || raw.name.trim().length > 100) throw new Error("Template name must be between 1 and 100 characters.");
  if (raw.kind !== "CREATIVE" && raw.kind !== "DOCUMENT") throw new Error("Choose a supported template type.");
  if (raw.kind === "CREATIVE") {
    const creative = validateCreativeDesignInput(raw.content);
    return { name: raw.name.trim(), kind: raw.kind, format: creative.creativeType, content: creative, assetIds: creative.sourceAssetIds, brandId: creative.brandId ?? null };
  }
  const design = validateDesignDocument(raw.content);
  return { name: raw.name.trim(), kind: raw.kind, format: design.format, content: design, assetIds: [...new Set(design.pages.flatMap((page) => page.imageAssetIds))], brandId: design.brandId };
}

async function validateReferences(tx: Prisma.TransactionClient, organizationId: string, workspaceId: string, template: ReturnType<typeof validate>) {
  if (template.brandId && !await tx.brand.findFirst({ where: { id: template.brandId, organizationId, workspaceId }, select: { id: true } })) throw new Error("The selected brand profile is unavailable in this workspace.");
  if (template.assetIds.length) {
    const assets = await tx.videoAsset.findMany({ where: { id: { in: template.assetIds }, organizationId, workspaceId, isCurrent: true, archivedAt: null, mimeType: { in: imageMimes } }, select: { id: true } });
    if (assets.length !== template.assetIds.length) throw new Error("One or more template images are unavailable in this workspace.");
  }
}

async function syncAssetUsage(tx: Prisma.TransactionClient, userId: string, organizationId: string, workspaceId: string, templateId: string, assetIds: string[]) {
  const current = await tx.assetUsage.findMany({ where: { organizationId, workspaceId, studio: "TEMPLATE", recordId: templateId }, select: { id: true, assetId: true } });
  const keep = new Set(assetIds);
  await tx.assetUsage.deleteMany({ where: { id: { in: current.filter((usage) => !keep.has(usage.assetId)).map((usage) => usage.id) } } });
  for (const assetId of assetIds) await tx.assetUsage.upsert({
    where: { organizationId_workspaceId_assetId_studio_recordId: { organizationId, workspaceId, assetId, studio: "TEMPLATE", recordId: templateId } },
    create: { id: randomUUID(), organizationId, workspaceId, assetId, studio: "TEMPLATE", recordId: templateId, createdByUserId: userId }, update: {},
  });
}

export async function listWorkspaceTemplates(userId: string, organizationId: string, workspaceId: string, kind?: TemplateKind) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.workspaceTemplate.findMany({ where: { organizationId, workspaceId, ...(kind ? { kind } : {}) }, orderBy: { updatedAt: "desc" } });
  });
}

export async function createWorkspaceTemplate(userId: string, organizationId: string, workspaceId: string, value: unknown) {
  const template = validate(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await validateReferences(tx, organizationId, workspaceId, template);
    const record = await tx.workspaceTemplate.create({ data: { id: randomUUID(), organizationId, workspaceId, name: template.name, kind: template.kind, format: template.format, content: template.content as Prisma.InputJsonValue, assetIds: template.assetIds, createdByUserId: userId } });
    await syncAssetUsage(tx, userId, organizationId, workspaceId, record.id, template.assetIds);
    return record;
  });
}

export async function deleteWorkspaceTemplate(userId: string, organizationId: string, workspaceId: string, templateId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const result = await tx.workspaceTemplate.deleteMany({ where: { id: templateId, organizationId, workspaceId } });
    if (!result.count) throw new Error("Template not found in this workspace.");
    await tx.assetUsage.deleteMany({ where: { organizationId, workspaceId, studio: "TEMPLATE", recordId: templateId } });
    return { deleted: true };
  });
}
