import { listVideoProjectVersions, restoreVideoProjectVersion } from "@/features/video-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; projectId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view video project history." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const versions = await listVideoProjectVersions(user.id, organizationId, workspaceId, projectId);
    return Response.json({ versions }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Video project history could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to restore a video project version." }, { status: 401 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as Record<string, unknown>).versionId !== "string") {
      return Response.json({ error: "Choose a saved version to restore." }, { status: 400 });
    }
    const versionId = (body as { versionId: string }).versionId;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(versionId)) {
      return Response.json({ error: "Choose a valid saved version." }, { status: 400 });
    }
    const { organizationId, workspaceId, projectId } = await context.params;
    const result = await restoreVideoProjectVersion(user.id, organizationId, workspaceId, projectId, versionId);
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The video version could not be restored."); }
}
