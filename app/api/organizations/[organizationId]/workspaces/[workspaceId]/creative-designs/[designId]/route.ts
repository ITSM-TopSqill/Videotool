import { deleteCreativeDesign, updateCreativeDesign } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; designId: string }> };
export async function PATCH(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request); if (originError) return originError;
  try {
    const user = await getRequestUser(request); if (!user) return Response.json({ error: "Sign in to update this creative." }, { status: 401 });
    const { organizationId, workspaceId, designId } = await context.params;
    const design = await updateCreativeDesign(user.id, organizationId, workspaceId, designId, await request.json());
    return Response.json({ design }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The creative could not be updated."); }
}
export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request); if (originError) return originError;
  try {
    const user = await getRequestUser(request); if (!user) return Response.json({ error: "Sign in to delete this creative." }, { status: 401 });
    const { organizationId, workspaceId, designId } = await context.params;
    return Response.json(await deleteCreativeDesign(user.id, organizationId, workspaceId, designId));
  } catch (error) { return apiError(error, "The creative could not be deleted."); }
}
