import { deleteDesignDocument, updateDesignDocument } from "@/features/design-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; documentId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to update this design." }, { status: 401 });
    const { organizationId, workspaceId, documentId } = await context.params;
    const document = await updateDesignDocument(user.id, organizationId, workspaceId, documentId, await request.json());
    return Response.json({ document }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The design could not be updated."); }
}

export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to delete this design." }, { status: 401 });
    const { organizationId, workspaceId, documentId } = await context.params;
    return Response.json(await deleteDesignDocument(user.id, organizationId, workspaceId, documentId));
  } catch (error) { return apiError(error, "The design could not be deleted."); }
}
