import { getCreativeImageGenerationJob, retryCreativeImageGenerationJob } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; jobId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view image generation." }, { status: 401 });
    const { organizationId, workspaceId, jobId } = await context.params;
    const job = await getCreativeImageGenerationJob(user.id, organizationId, workspaceId, jobId);
    return Response.json({ job }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Image generation status could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to retry image generation." }, { status: 401 });
    const { organizationId, workspaceId, jobId } = await context.params;
    const job = await retryCreativeImageGenerationJob(user.id, organizationId, workspaceId, jobId);
    return Response.json({ job }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Image generation could not be retried."); }
}
