import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { deleteProjectForWorkspace } from "@/features/projects/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ organizationId: string; workspaceId: string; projectId: string }> }
) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to delete a project." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    return Response.json(await deleteProjectForWorkspace(user.id, organizationId, workspaceId, projectId), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiError(error, "The project could not be deleted.");
  }
}
