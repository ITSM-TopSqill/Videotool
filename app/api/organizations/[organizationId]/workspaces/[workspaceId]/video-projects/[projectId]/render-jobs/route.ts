import { createVideoRenderJob, listVideoRenderJobs } from "@/features/video-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; projectId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view render requests." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    return Response.json({ jobs: await listVideoRenderJobs(user.id, organizationId, workspaceId, projectId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Render requests could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to request a video render." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const idempotencyKey = request.headers.get("idempotency-key") ?? "";
    const job = await createVideoRenderJob(user.id, organizationId, workspaceId, projectId, idempotencyKey);
    return Response.json({ job }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "A render request could not be created."); }
}
