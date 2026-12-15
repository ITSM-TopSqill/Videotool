import { archiveVideoAsset, restoreVideoAsset } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> }) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to archive this asset." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await params;
    return Response.json(await archiveVideoAsset(user.id, organizationId, workspaceId, assetId));
  } catch (error) { return apiError(error, "Asset could not be archived."); }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> }) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to restore this asset." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await params;
    return Response.json(await restoreVideoAsset(user.id, organizationId, workspaceId, assetId));
  } catch (error) { return apiError(error, "Asset could not be restored."); }
}
