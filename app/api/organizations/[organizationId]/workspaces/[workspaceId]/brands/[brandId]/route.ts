import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { deleteWorkspaceBrand, updateWorkspaceBrand } from "@/features/brands/service";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; brandId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to update a brand." }, { status: 401 });
    const { organizationId, workspaceId, brandId } = await context.params;
    const brand = await updateWorkspaceBrand(user.id, organizationId, workspaceId, brandId, await request.json());
    return Response.json({ brand }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "The brand could not be updated.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to delete a brand." }, { status: 401 });
    const { organizationId, workspaceId, brandId } = await context.params;
    return Response.json(await deleteWorkspaceBrand(user.id, organizationId, workspaceId, brandId), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiError(error, "The brand could not be deleted.");
  }
}
