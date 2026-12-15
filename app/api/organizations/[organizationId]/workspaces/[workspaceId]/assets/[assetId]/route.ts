import { deleteVideoAsset, listAssetVersions, replaceVideoAssetVersion } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type Context = { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view asset versions." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await context.params;
    return Response.json({ versions: await listAssetVersions(user.id, organizationId, workspaceId, assetId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Asset versions could not be loaded."); }
}

export async function PATCH(request: Request, context: Context) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to replace this asset." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await context.params;
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose a replacement file." }, { status: 400 });
    return Response.json({ asset: await replaceVideoAssetVersion(user.id, organizationId, workspaceId, assetId, { bytes: new Uint8Array(await file.arrayBuffer()), originalName: file.name }) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Asset replacement failed; the previous version remains available."); }
}

export async function DELETE(request: Request, context: Context) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to delete this asset." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await context.params;
    return Response.json(await deleteVideoAsset(user.id, organizationId, workspaceId, assetId));
  } catch (error) { return apiError(error, "Asset could not be deleted."); }
}
