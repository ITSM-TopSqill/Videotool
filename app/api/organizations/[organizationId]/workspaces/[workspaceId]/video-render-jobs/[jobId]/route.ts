import { updateVideoRenderJobState } from "@/features/video-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; jobId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to manage this render request." }, { status: 401 });
    const { organizationId, workspaceId, jobId } = await context.params;
    const body: unknown = await request.json();
    if (typeof body !== "object" || body === null || !("action" in body) || (body.action !== "retry" && body.action !== "cancel")) throw new Error("Choose retry or cancel for this render request.");
    const job = await updateVideoRenderJobState(user.id, organizationId, workspaceId, jobId, body.action);
    return Response.json({ job }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The render request could not be changed."); }
}
