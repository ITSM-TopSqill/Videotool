import { updateVideoGenerationJobState } from "@/features/video-studio/generation-jobs";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; projectId: string; jobId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to update AI generation jobs." }, { status: 401 });
    const { organizationId, workspaceId, jobId } = await context.params;
    const body = await request.json() as { action?: string };
    if (body.action !== "retry" && body.action !== "cancel") {
      return Response.json({ error: "Choose retry or cancel for this generation job." }, { status: 400 });
    }
    const job = await updateVideoGenerationJobState(user.id, organizationId, workspaceId, jobId, body.action);
    return Response.json({ job }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Generation job could not be updated.");
  }
}
