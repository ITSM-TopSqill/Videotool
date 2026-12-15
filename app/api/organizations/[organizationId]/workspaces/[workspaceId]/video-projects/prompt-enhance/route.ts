import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { discoverVideoGenerationProvider, resolveConfiguredVideoGenerationStatus } from "@/features/ai-video/provider-registry";
import { validateProductionMediaKit } from "@/features/video-studio/media-roles";
import { enhanceProductionPrompt } from "@/features/video-studio/prompt-enhancement";
import { validateReferencePacks } from "@/features/video-studio/reference-packs";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

/**
 * Prompt enhancement: structured template drafts by default.
 * Optional local Ollama polish when AI_TEXT_PROVIDER=ollama is configured.
 * Never starts paid generation or paid cloud text APIs.
 */
export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to enhance a video prompt." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const body = await request.json() as {
      originalPrompt?: string;
      selectedMedia?: unknown;
      understanding?: unknown;
      productionCategoryId?: string;
      productionTypeName?: string;
      creationMode?: string;
      visualStyle?: string;
      targetAudience?: string;
      platformHint?: string;
      durationSeconds?: number;
      aspectRatio?: string;
      sceneCount?: number;
      preferLocalTextProvider?: boolean;
      referencePacks?: unknown;
    };
    const kit = validateProductionMediaKit({
      selected: body.selectedMedia || [],
      understanding: body.understanding || null,
    });
    const referencePacks = validateReferencePacks(body.referencePacks);
    const provider = discoverVideoGenerationProvider();
    const status = resolveConfiguredVideoGenerationStatus();
    const result = await enhanceProductionPrompt({
      originalPrompt: body.originalPrompt || "",
      selected: kit.selected,
      understanding: kit.understanding,
      productionCategoryId: body.productionCategoryId,
      productionTypeName: body.productionTypeName,
      creationMode: body.creationMode,
      visualStyle: body.visualStyle,
      targetAudience: body.targetAudience,
      platformHint: body.platformHint,
      durationSeconds: body.durationSeconds,
      aspectRatio: body.aspectRatio,
      sceneCount: body.sceneCount,
      referencePacks,
      preferLocalTextProvider: Boolean(body.preferLocalTextProvider),
      modelCapabilities: {
        providerId: provider?.id || null,
        modes: provider?.capabilities.modes,
        maxDurationSeconds: provider?.capabilities.maxDurationSeconds,
        resolutions: provider?.capabilities.resolutions,
        supportsNegativePrompt: true,
      },
    });
    return Response.json({
      version: result.version,
      usedAiTextProvider: result.usedAiTextProvider,
      textProviderStatus: result.textProviderStatus,
      engineStatus: status.message,
      notice: result.usedAiTextProvider
        ? "Local Ollama polished this draft. Review before any video generation. No paid API was called."
        : result.version.honestyNotice,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Prompt enhancement could not be completed.");
  }
}
