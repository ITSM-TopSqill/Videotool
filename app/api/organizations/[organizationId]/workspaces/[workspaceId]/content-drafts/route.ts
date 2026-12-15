import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { createContentDraft, listContentDrafts } from "@/features/content-drafts/service";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view content drafts." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const drafts = await listContentDrafts(user.id, organizationId, workspaceId);
    return Response.json({ drafts }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Content drafts could not be loaded.");
  }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to create a content draft." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const draft = await createContentDraft(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ draft }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "The content draft could not be created.");
  }
}
