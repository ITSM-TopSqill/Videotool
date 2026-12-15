import { deleteCreativeBrandStyle } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; styleId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to remove a reusable style." }, { status: 401 });
    const { organizationId, workspaceId, styleId } = await context.params;
    return Response.json(await deleteCreativeBrandStyle(user.id, organizationId, workspaceId, styleId));
  } catch (error) { return apiError(error, "Reusable style could not be removed."); }
}
