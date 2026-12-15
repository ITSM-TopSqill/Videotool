import { randomUUID } from "node:crypto";
import { withTenantContext, withUserContext } from "@/lib/tenant-context";

export type IndustryChoice = {
  selectionType: "GENERAL_BUSINESS" | "CUSTOM_INDUSTRY";
  customIndustryName?: string;
};

type OrganizationInput = IndustryChoice & {
  name: string;
  workspaceName: string;
};

function normalizeName(value: string, label: string): string {
  if (typeof value !== "string") throw new Error(`${label} must be between 2 and 80 characters.`);
  const normalized = value.trim();
  if (normalized.length < 2 || normalized.length > 80) {
    throw new Error(`${label} must be between 2 and 80 characters.`);
  }
  return normalized;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
}

function validatedIndustry(choice: IndustryChoice) {
  if (typeof choice !== "object" || choice === null) {
    throw new Error("Choose General Business or enter a Custom Industry.");
  }
  if (choice.selectionType === "GENERAL_BUSINESS") {
    return { selectionType: "GENERAL_BUSINESS" as const, customIndustryName: null };
  }

  if (choice.selectionType === "CUSTOM_INDUSTRY") {
    const name = choice.customIndustryName?.trim() ?? "";
    if (name.length < 2 || name.length > 80) {
      throw new Error("Enter a custom industry name between 2 and 80 characters.");
    }
    return { selectionType: "CUSTOM_INDUSTRY" as const, customIndustryName: name };
  }

  throw new Error("Choose General Business or enter a Custom Industry.");
}

export async function createOrganizationForUser(userId: string, input: OrganizationInput) {
  const organizationName = normalizeName(input.name, "Organization name");
  const workspaceName = normalizeName(input.workspaceName, "Workspace name");
  const industry = validatedIndustry(input);
  const organizationId = randomUUID();
  const workspaceId = randomUUID();
  const uniqueSuffix = organizationId.slice(0, 8);
  const organizationSlug = `${slugify(organizationName) || "organization"}-${uniqueSuffix}`;
  const workspaceSlug = `${slugify(workspaceName) || "workspace"}-${workspaceId.slice(0, 8)}`;

  return withTenantContext({ userId, organizationId }, async (tx) => {
    await tx.$queryRaw`
      SELECT set_config('app.organization_bootstrap_id', ${organizationId}, true)
    `;
    const organization = await tx.organization.create({
      data: {
        id: organizationId,
        name: organizationName,
        slug: organizationSlug,
        creatorUserId: userId,
      },
    });

    const membership = await tx.membership.create({
      data: {
        organizationId,
        userId,
        role: "OWNER",
      },
    });

    const workspace = await tx.workspace.create({
      data: {
        id: workspaceId,
        organizationId,
        name: workspaceName,
        slug: workspaceSlug,
      },
    });

    const preference = await tx.workspaceIndustry.create({
      data: {
        organizationId,
        workspaceId,
        updatedByUserId: userId,
        ...industry,
      },
    });

    return {
      organization: { id: organization.id, name: organization.name },
      membership: { role: membership.role },
      workspaces: [{
        id: workspace.id,
        name: workspace.name,
        industry: {
          selectionType: preference.selectionType,
          industryPackId: preference.industryPackId,
          customIndustryName: preference.customIndustryName,
        },
      }],
    };
  });
}

export async function createWorkspaceForUser(
  userId: string,
  organizationId: string,
  nameValue: string
) {
  const name = normalizeName(nameValue, "Workspace name");
  const workspaceId = randomUUID();
  const slug = `${slugify(name) || "workspace"}-${workspaceId.slice(0, 8)}`;

  return withTenantContext({ userId, organizationId }, async (tx) => {
    const membership = await tx.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!membership || !["OWNER", "ADMIN"].includes(membership.role)) {
      throw new Error("You need an organization owner or admin role to add a workspace.");
    }

    const workspace = await tx.workspace.create({
      data: { id: workspaceId, organizationId, name, slug },
    });
    const industry = await tx.workspaceIndustry.create({
      data: { organizationId, workspaceId, updatedByUserId: userId },
    });
    return { ...workspace, industry };
  });
}

export async function updateWorkspaceIndustry(
  userId: string,
  organizationId: string,
  workspaceId: string,
  choice: IndustryChoice
) {
  const industry = validatedIndustry(choice);

  return withTenantContext({ userId, organizationId }, async (tx) => {
    const membership = await tx.membership.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
    });
    if (!membership || !["OWNER", "ADMIN"].includes(membership.role)) {
      throw new Error("Only an organization owner or admin can change workspace settings.");
    }

    const workspace = await tx.workspace.findUnique({
      where: { organizationId_id: { organizationId, id: workspaceId } },
      select: { id: true },
    });
    if (!workspace) throw new Error("Workspace not found in this organization.");

    return tx.workspaceIndustry.update({
      where: { organizationId_workspaceId: { organizationId, workspaceId } },
      data: { ...industry, updatedByUserId: userId },
    });
  });
}

export async function listOrganizationsForUser(userId: string) {
  const memberships = await withUserContext(userId, (tx) =>
    tx.membership.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
      select: { organizationId: true, role: true },
    })
  );

  return Promise.all(
    memberships.map(({ organizationId, role }) =>
      withTenantContext({ userId, organizationId }, async (tx) => {
        const organization = await tx.organization.findUnique({
          where: { id: organizationId },
          select: { id: true, name: true, slug: true },
        });
        if (!organization) return null;
        const workspaces = await tx.workspace.findMany({
          where: { organizationId },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            industry: {
              select: {
                selectionType: true,
                industryPackId: true,
                customIndustryName: true,
              },
            },
          },
        });
        return { ...organization, role, workspaces };
      })
    )
  ).then((organizations) => organizations.filter((organization) => organization !== null));
}
