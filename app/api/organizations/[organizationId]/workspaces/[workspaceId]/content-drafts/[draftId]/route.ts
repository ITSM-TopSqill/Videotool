import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { deleteContentDraft, updateContentDraft } from "@/features/content-drafts/service";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; draftId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to update a content draft." }, { status: 401 });
    const { organizationId, workspaceId, draftId } = await context.params;
    const draft = await updateContentDraft(user.id, organizationId, workspaceId, draftId, await request.json());
    return Response.json({ draft }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "The content draft could not be updated.");
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to delete a content draft." }, { status: 401 });
    const { organizationId, workspaceId, draftId } = await context.params;
    return Response.json(await deleteContentDraft(user.id, organizationId, workspaceId, draftId), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiError(error, "The content draft could not be deleted.");
  }
}
