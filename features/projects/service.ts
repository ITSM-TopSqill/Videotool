import { randomUUID } from "node:crypto";
import type { Prisma } from "@/src/generated/prisma/client";
import { withTenantContext } from "@/lib/tenant-context";

export type ProjectInput = {
  name: string;
  industry: string;
  brand: string;
  audience: string;
  language: string;
  contentTypes: string[];
  frequency: string;
};

function requiredText(value: unknown, field: string, maxLength = 160) {
  if (typeof value !== "string") throw new Error(`${field} is required.`);
  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new Error(`${field} must be between 1 and ${maxLength} characters.`);
  }
  return normalized;
}

export function validateProjectInput(value: unknown): ProjectInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Enter valid project details.");
  }
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.contentTypes) || input.contentTypes.length < 1 || input.contentTypes.length > 12) {
    throw new Error("Choose between 1 and 12 content types.");
  }

  return {
    name: requiredText(input.name, "Project name", 100),
    industry: requiredText(input.industry, "Industry", 100),
    brand: typeof input.brand === "string" ? input.brand.trim().slice(0, 120) : "",
    audience: typeof input.audience === "string" ? input.audience.trim().slice(0, 240) : "",
    language: requiredText(input.language, "Language", 80),
    contentTypes: input.contentTypes.map((item) => requiredText(item, "Content type", 40)),
    frequency: requiredText(input.frequency, "Publishing frequency", 80),
  };
}

async function assertWorkspaceMember(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  workspaceId: string
) {
  const membership = await tx.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { role: true },
  });
  if (!membership) throw new Error("You need to belong to this organization to access its projects.");

  const workspace = await tx.workspace.findUnique({
    where: { organizationId_id: { organizationId, id: workspaceId } },
    select: { id: true, name: true },
  });
  if (!workspace) throw new Error("Workspace not found in this organization.");
  return workspace;
}

export async function listProjectsForWorkspace(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    const workspace = await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const projects = await tx.project.findMany({
      where: { organizationId, workspaceId },
      orderBy: { createdAt: "desc" },
    });
    return { workspace, projects };
  });
}

export async function createProjectForWorkspace(
  userId: string,
  organizationId: string,
  workspaceId: string,
  value: unknown
) {
  const project = validateProjectInput(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.project.create({ data: { id: randomUUID(), organizationId, workspaceId, ...project } });
  });
}

export type LegacyProjectImportResult = {
  importedCount: number;
  skippedCount: number;
  rejected: Array<{ sourceId: number | null; reason: string }>;
};

export async function importLegacyProjectsForWorkspace(
  userId: string,
  organizationId: string,
  workspaceId: string,
  value: unknown
): Promise<LegacyProjectImportResult> {
  if (!Array.isArray(value)) throw new Error("Choose a valid list of local projects to import.");
  if (value.length > 100) throw new Error("Import no more than 100 projects in one request.");

  const rejected: LegacyProjectImportResult["rejected"] = [];
  const valid: Array<{ sourceId: number; project: ProjectInput }> = [];
  for (const item of value) {
    const source = typeof item === "object" && item !== null ? item as Record<string, unknown> : null;
    const sourceId = source && typeof source.id === "number" && Number.isSafeInteger(source.id) && source.id >= 0
      ? source.id
      : null;
    if (sourceId === null) {
      rejected.push({ sourceId: null, reason: "This record has no valid local project ID." });
      continue;
    }
    try {
      valid.push({ sourceId, project: validateProjectInput(source) });
    } catch (error) {
      rejected.push({ sourceId, reason: error instanceof Error ? error.message : "Project details are invalid." });
    }
  }

  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    if (valid.length === 0) return { importedCount: 0, skippedCount: 0, rejected };
    const result = await tx.project.createMany({
      data: valid.map(({ sourceId, project }) => ({
        id: randomUUID(),
        organizationId,
        workspaceId,
        legacyId: String(sourceId),
        ...project,
      })),
      skipDuplicates: true,
    });
    return {
      importedCount: result.count,
      skippedCount: valid.length - result.count,
      rejected,
    };
  });
}

export async function deleteProjectForWorkspace(
  userId: string,
  organizationId: string,
  workspaceId: string,
  projectId: string
) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const result = await tx.project.deleteMany({ where: { id: projectId, organizationId, workspaceId } });
    if (result.count === 0) throw new Error("Project not found in this workspace.");
    return { deleted: true };
  });
}
