import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { planVideoProduction } from "@/features/video-studio/production-planner";
import { validateProductionMediaKit } from "@/features/video-studio/media-roles";
import { referencePackAssetIds, validateCategoryPanelSettings, validateReferencePacks } from "@/features/video-studio/reference-packs";
import { listWorkspaceAssets } from "@/features/assets/workspace-assets";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to plan a video production." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const body = await request.json() as {
      description?: string;
      preferredCategoryId?: string;
      language?: string;
      targetDurationSeconds?: number;
      audienceHint?: string;
      platformHint?: string;
      aspectRatio?: string;
      qualityPreference?: "HD" | "FULL_HD" | "UHD_4K" | "BEST_AVAILABLE" | null;
      enhancedPrompt?: string;
      selectedMedia?: unknown;
      understanding?: unknown;
      referencePacks?: unknown;
      categoryPanelSettings?: unknown;
    };
    const mediaKit = validateProductionMediaKit({
      selected: body.selectedMedia || [],
      understanding: body.understanding || null,
    });
    const referencePacks = validateReferencePacks(body.referencePacks);
    const categoryPanelSettings = validateCategoryPanelSettings(body.categoryPanelSettings);
    const packAssetIds = referencePackAssetIds(referencePacks);
    if (mediaKit.selected.length || packAssetIds.length) {
      const library = await listWorkspaceAssets(user.id, organizationId, workspaceId);
      const allowed = new Set(library.map((asset) => asset.id));
      for (const item of mediaKit.selected) {
        if (!allowed.has(item.assetId)) throw new Error("One or more selected media assets are not available in this workspace library.");
      }
      for (const assetId of packAssetIds) {
        if (!allowed.has(assetId)) throw new Error("One or more reference-pack assets are not available in this workspace library.");
      }
    }
    const plan = await planVideoProduction({
      description: body.description || "",
      preferredCategoryId: body.preferredCategoryId,
      language: body.language,
      targetDurationSeconds: body.targetDurationSeconds,
      audienceHint: body.audienceHint,
      platformHint: body.platformHint,
      aspectRatio: body.aspectRatio,
      qualityPreference: body.qualityPreference,
      enhancedPrompt: body.enhancedPrompt,
      selectedMedia: mediaKit.selected,
      understanding: mediaKit.understanding,
      referencePacks,
      categoryPanelSettings,
    });
    return Response.json({
      plan,
      notice: "Editable production plan only. No GPU rental and no generation job were started.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Production plan could not be created.");
  }
}
