import { randomUUID } from "node:crypto";
import type { Prisma } from "@/src/generated/prisma/client";
import { withTenantContext } from "@/lib/tenant-context";

export type BrandInput = { name: string; description: string; audience: string; voice: string };

function text(value: unknown, field: string, maxLength: number, required = false) {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return "";
    throw new Error(`${field} must be text.`);
  }
  const normalized = value.trim();
  if (required && !normalized) throw new Error(`${field} is required.`);
  if (normalized.length > maxLength) throw new Error(`${field} cannot be longer than ${maxLength} characters.`);
  return normalized;
}

export function validateBrandInput(value: unknown): BrandInput {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Enter valid brand details.");
  }
  const input = value as Record<string, unknown>;
  return {
    name: text(input.name, "Brand name", 100, true),
    description: text(input.description, "Description", 500),
    audience: text(input.audience, "Audience", 240),
    voice: text(input.voice, "Brand voice", 240),
  };
}

async function workspaceForMember(
  tx: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  workspaceId: string,
  requireAdmin = false
) {
  const membership = await tx.membership.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { role: true },
  });
  if (!membership) throw new Error("You need to belong to this organization to access its brands.");
  if (requireAdmin && !["OWNER", "ADMIN"].includes(membership.role)) {
    throw new Error("Only an organization owner or admin can manage workspace brands.");
  }
  const workspace = await tx.workspace.findUnique({
    where: { organizationId_id: { organizationId, id: workspaceId } },
    select: { id: true },
  });
  if (!workspace) throw new Error("Workspace not found in this organization.");
}

export async function listWorkspaceBrands(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await workspaceForMember(tx, userId, organizationId, workspaceId);
    return tx.brand.findMany({
      where: { organizationId, workspaceId },
      orderBy: { createdAt: "asc" },
    });
  });
}

export async function createWorkspaceBrand(
  userId: string,
  organizationId: string,
  workspaceId: string,
  value: unknown
) {
  const brand = validateBrandInput(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await workspaceForMember(tx, userId, organizationId, workspaceId, true);
    return tx.brand.create({ data: { id: randomUUID(), organizationId, workspaceId, ...brand } });
  });
}

export async function updateWorkspaceBrand(
  userId: string,
  organizationId: string,
  workspaceId: string,
  brandId: string,
  value: unknown
) {
  const brand = validateBrandInput(value);
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await workspaceForMember(tx, userId, organizationId, workspaceId, true);
    const result = await tx.brand.updateMany({ where: { id: brandId, organizationId, workspaceId }, data: brand });
    if (result.count === 0) throw new Error("Brand not found in this workspace.");
    return tx.brand.findUnique({ where: { id: brandId } });
  });
}

export async function deleteWorkspaceBrand(
  userId: string,
  organizationId: string,
  workspaceId: string,
  brandId: string
) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await workspaceForMember(tx, userId, organizationId, workspaceId, true);
    const result = await tx.brand.deleteMany({ where: { id: brandId, organizationId, workspaceId } });
    if (result.count === 0) throw new Error("Brand not found in this workspace.");
    return { deleted: true };
  });
}
