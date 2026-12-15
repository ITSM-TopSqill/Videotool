import { randomUUID } from "node:crypto";
import type { Prisma } from "@/src/generated/prisma/client";
import { withTenantContext } from "@/lib/tenant-context";

export type ContentDraftInput = {
  title: string;
  contentType: string;
  body: string;
  language: string;
  projectId?: string | null;
  brandId?: string | null;
};

function requiredText(value: unknown, field: string, maxLength: number) {
  if (typeof value !== "string") throw new Error(`${field} is required.`);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new Error(`${field} must be between 1 and ${maxLength} characters.`);
  }
  return normalized;
}

export function optionalRecordId(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error(`${field} must be a valid workspace record ID.`);
  }
  return value;
}

export function validateContentDraft(value: unknown): ContentDraftInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Enter valid content draft details.");
  }
  const input = value as Record<string, unknown>;
  if (input.body !== undefined && typeof input.body !== "string") throw new Error("Draft body must be text.");
  const body = typeof input.body === "string" ? input.body.trim() : "";
  if (body.length > 15_000) throw new Error("Draft content cannot be longer than 15000 characters.");
  return {
    title: requiredText(input.title, "Title", 120),
    contentType: requiredText(input.contentType, "Content type", 80),
    body,
    language: requiredText(input.language, "Language", 80),
    projectId: optionalRecordId(input.projectId, "Project"),
    brandId: optionalRecordId(input.brandId, "Brand"),
  };
}

export async function assertWorkspaceMember(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  workspaceId: string
) {
  const membership = await tx.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { userId: true },
  });
  if (!membership) throw new Error("You need to belong to this organization to access its content drafts.");
  const workspace = await tx.workspace.findUnique({
    where: { organizationId_id: { organizationId, id: workspaceId } },
    select: { id: true },
  });
  if (!workspace) throw new Error("Workspace not found in this organization.");
}

export async function assertContextRecords(
  tx: Prisma.TransactionClient,
  organizationId: string,
  workspaceId: string,
  context: { projectId: string | null; brandId: string | null }
) {
  if (context.projectId) {
    const project = await tx.project.findFirst({ where: { id: context.projectId, organizationId, workspaceId }, select: { id: true } });
    if (!project) throw new Error("Project not found in this workspace.");
  }
  if (context.brandId) {
    const brand = await tx.brand.findFirst({ where: { id: context.brandId, organizationId, workspaceId }, select: { id: true } });
    if (!brand) throw new Error("Brand not found in this workspace.");
  }
}

export async function listContentDrafts(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.contentDraft.findMany({
      where: { organizationId, workspaceId },
      orderBy: { updatedAt: "desc" },
    });
  });
}

export async function createContentDraft(
  userId: string,
  organizationId: string,
  workspaceId: string,
  value: unknown
) {
  const draft = validateContentDraft(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await assertContextRecords(tx, organizationId, workspaceId, { projectId: draft.projectId ?? null, brandId: draft.brandId ?? null });
    return tx.contentDraft.create({ data: { id: randomUUID(), organizationId, workspaceId, ...draft } });
  });
}

export async function updateContentDraft(
  userId: string,
  organizationId: string,
  workspaceId: string,
  draftId: string,
  value: unknown
) {
  const draft = validateContentDraft(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await assertContextRecords(tx, organizationId, workspaceId, { projectId: draft.projectId ?? null, brandId: draft.brandId ?? null });
    const result = await tx.contentDraft.updateMany({ where: { id: draftId, organizationId, workspaceId }, data: draft });
    if (result.count === 0) throw new Error("Content draft not found in this workspace.");
    return tx.contentDraft.findUnique({ where: { id: draftId } });
  });
}

export async function deleteContentDraft(
  userId: string,
  organizationId: string,
  workspaceId: string,
  draftId: string
) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const result = await tx.contentDraft.deleteMany({ where: { id: draftId, organizationId, workspaceId } });
    if (result.count === 0) throw new Error("Content draft not found in this workspace.");
    return { deleted: true };
  });
}
