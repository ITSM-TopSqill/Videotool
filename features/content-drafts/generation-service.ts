import { randomUUID } from "node:crypto";
import { withTenantContext } from "@/lib/tenant-context";
import { assertContextRecords, assertWorkspaceMember, optionalRecordId } from "./service";
import { resolveTextProvider } from "@/features/ai-text/providers";
import type { TextGenerationInput, TextProvider } from "@/features/ai-text/types";

function requiredText(value: unknown, field: string, maxLength: number) {
  if (typeof value !== "string") throw new Error(`${field} is required.`);
  const result = value.trim();
  if (!result || result.length > maxLength) throw new Error(`${field} must be between 1 and ${maxLength} characters.`);
  return result;
}

function optionalText(value: unknown, field: string, maxLength: number) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const result = value.trim();
  if (result.length > maxLength) throw new Error(`${field} cannot be longer than ${maxLength} characters.`);
  return result;
}

export function validateGenerationRequest(value: unknown): TextGenerationInput & { projectId: string | null; brandId: string | null } {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("Enter valid generation details.");
  const input = value as Record<string, unknown>;
  const brief = requiredText(input.brief, "Brief", 3000);
  const requestedTitle = optionalText(input.title, "Title", 120);
  return {
    brief,
    title: requestedTitle || brief.slice(0, 120),
    contentType: requiredText(input.contentType, "Content type", 80),
    language: requiredText(input.language, "Language", 80),
    tone: requiredText(input.tone, "Tone", 100),
    platform: optionalText(input.platform, "Platform", 80),
    projectId: optionalRecordId(input.projectId, "Project"),
    brandId: optionalRecordId(input.brandId, "Brand"),
  };
}

export async function generateContentDraftForWorkspace(
  userId: string,
  organizationId: string,
  workspaceId: string,
  value: unknown,
  selectedProvider?: TextProvider
) {
  const input = validateGenerationRequest(value);
  const resolution = selectedProvider ? null : resolveTextProvider();
  const provider = selectedProvider ?? resolution?.provider;
  if (!provider) throw new Error(`No text provider is configured. ${resolution?.status.message ?? "Generation is unavailable."}`);

  const context = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await assertContextRecords(tx, organizationId, workspaceId, input);
    const project = input.projectId
      ? await tx.project.findFirst({ where: { id: input.projectId, organizationId, workspaceId }, select: { name: true, industry: true, brand: true, audience: true } })
      : null;
    const brand = input.brandId
      ? await tx.brand.findFirst({ where: { id: input.brandId, organizationId, workspaceId }, select: { name: true, description: true, audience: true, voice: true } })
      : null;
    return { project, brand };
  });

  let generated: Awaited<ReturnType<TextProvider["generate"]>>;
  try {
    generated = await provider.generate({ ...input, project: context.project, brand: context.brand });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("The local text provider")) throw error;
    throw new Error("The configured text provider failed to create a draft. You can still save a draft manually and retry later.");
  }
  const body = generated.text.trim();
  if (!body) throw new Error("The configured text provider returned an empty draft.");
  if (body.length > 15_000) throw new Error("The generated draft is longer than the 15000 character limit. Shorten the brief and retry.");

  const draft = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    await assertContextRecords(tx, organizationId, workspaceId, input);
    return tx.contentDraft.create({
      data: {
        id: randomUUID(),
        organizationId,
        workspaceId,
        projectId: input.projectId,
        brandId: input.brandId,
        title: input.title,
        contentType: input.contentType,
        body,
        language: input.language,
        generationBrief: input.brief,
        generationTone: input.tone,
        generationPlatform: input.platform,
        generationProviderId: provider.id,
        generationInputTokens: generated.inputTokens,
        generationOutputTokens: generated.outputTokens,
      },
    });
  });

  return {
    draft,
    provider: { id: provider.id, label: provider.label, mode: provider.mode },
  };
}
