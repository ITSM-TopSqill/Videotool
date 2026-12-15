import { removeAssetUsage } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

export async function DELETE(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string; usageId: string }> }) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to remove this asset reference." }, { status: 401 });
    const { organizationId, workspaceId, assetId, usageId } = await params;
    return Response.json(await removeAssetUsage(user.id, organizationId, workspaceId, assetId, usageId));
  } catch (error) { return apiError(error, "Asset reference could not be removed."); }
}
