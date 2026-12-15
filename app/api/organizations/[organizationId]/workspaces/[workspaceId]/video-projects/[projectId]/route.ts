import { deleteVideoProject, saveVideoProject } from "@/features/video-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; projectId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to update this video project." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const project = await saveVideoProject(user.id, organizationId, workspaceId, await request.json(), projectId);
    return Response.json({ project }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The video project could not be updated."); }
}

export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to delete this video project." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    return Response.json(await deleteVideoProject(user.id, organizationId, workspaceId, projectId));
  } catch (error) { return apiError(error, "The video project could not be deleted."); }
}
