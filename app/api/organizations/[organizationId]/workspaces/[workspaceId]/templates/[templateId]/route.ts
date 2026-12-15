import { deleteWorkspaceTemplate } from "@/features/templates/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; templateId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to remove a workspace template." }, { status: 401 });
    const { organizationId, workspaceId, templateId } = await context.params;
    return Response.json(await deleteWorkspaceTemplate(user.id, organizationId, workspaceId, templateId));
  } catch (error) { return apiError(error, "Workspace template could not be removed."); }
}
