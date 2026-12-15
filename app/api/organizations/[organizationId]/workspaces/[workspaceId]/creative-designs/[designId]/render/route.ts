import { addCreativeOutputAsset, getCreativeDesignForRendering } from "@/features/creative-studio/service";
import { renderCreativePng } from "@/features/creative-studio/png-renderer";
import { getWorkspaceAssetContent, saveWorkspaceAsset } from "@/features/assets/workspace-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; designId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to render this creative." }, { status: 401 });
    const { organizationId, workspaceId, designId } = await context.params;
    const design = await getCreativeDesignForRendering(user.id, organizationId, workspaceId, designId);
    const state = design.designState;
    const [source, logo] = await Promise.all([state.sourceAssetId, state.logoAssetId].map(async (assetId) => {
      if (!assetId) return null;
      const { bytes, asset } = await getWorkspaceAssetContent(user.id, organizationId, workspaceId, assetId);
      return { bytes, mimeType: asset.mimeType };
    }));
    const bytes = await renderCreativePng({ design, source, logo });
    if (bytes.byteLength > 50 * 1024 * 1024) throw new Error("The rendered PNG exceeds the workspace asset size limit.");
    const asset = await saveWorkspaceAsset(user.id, organizationId, workspaceId, {
      bytes,
      originalName: `${design.title}.png`,
      description: "Server-rendered editable Creative Studio composition",
      tags: ["creative-export", "png"],
    });
    const savedDesign = await addCreativeOutputAsset(user.id, organizationId, workspaceId, designId, asset.id);
    return Response.json({ asset, design: savedDesign, width: design.width, height: design.height, mimeType: "image/png" }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "The creative export could not be rendered.");
  }
}
