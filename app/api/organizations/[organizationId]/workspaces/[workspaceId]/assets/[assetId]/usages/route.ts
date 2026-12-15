import { addAssetUsage, listAssetUsages } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view asset references." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await params;
    return Response.json({ usages: await listAssetUsages(user.id, organizationId, workspaceId, assetId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Asset references could not be loaded."); }
}

export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> }) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to link this asset." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await params;
    const body = await request.json() as { studio?: unknown; recordId?: unknown };
    if (typeof body.studio !== "string" || typeof body.recordId !== "string") return Response.json({ error: "Choose a valid studio and record." }, { status: 400 });
    return Response.json({ usage: await addAssetUsage(user.id, organizationId, workspaceId, assetId, body.studio, body.recordId) }, { status: 201 });
  } catch (error) { return apiError(error, "Asset could not be linked."); }
}
