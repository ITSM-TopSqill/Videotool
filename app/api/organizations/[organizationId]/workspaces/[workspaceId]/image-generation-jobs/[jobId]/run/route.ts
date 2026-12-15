import { getCreativeImageGenerationJob } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; jobId: string }> };

/**
 * Compatibility endpoint: generation is performed only by the separate worker.
 * This route acknowledges the persisted queue record and never renders inline.
 */
export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to check image generation." }, { status: 401 });
    const { organizationId, workspaceId, jobId } = await context.params;
    const job = await getCreativeImageGenerationJob(user.id, organizationId, workspaceId, jobId);
    return Response.json({ job, message: "This job runs in the separate image worker." }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Image generation job could not be checked.");
  }
}
