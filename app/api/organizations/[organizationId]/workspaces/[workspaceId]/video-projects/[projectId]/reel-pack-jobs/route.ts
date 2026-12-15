import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { summarizeReelPackProgress, validateReelCollection } from "@/features/video-studio/reel-packaging";
import {
  cancelActiveReelPackJobs,
  createReelPackRenderJobs,
  listVideoRenderJobs,
  validateVideoProject,
} from "@/features/video-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; projectId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view reel-pack progress." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const jobs = await listVideoRenderJobs(user.id, organizationId, workspaceId, projectId);
    const project = await withTenantContext({ userId: user.id, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, user.id, organizationId, workspaceId);
      return tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId } });
    });
    if (!project) return Response.json({ error: "Video project not found in this workspace." }, { status: 404 });
    const validated = validateVideoProject(project);
    const collection = validateReelCollection(validated.reelCollection);
    return Response.json({
      collection,
      progress: summarizeReelPackProgress(collection.reels, jobs.map((job) => ({
        id: job.id,
        reelId: job.reelId,
        status: job.status,
        progress: job.progress,
        outputAssetId: job.outputAssetId,
        errorMessage: job.errorMessage,
      }))),
      jobs,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Reel-pack progress could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to queue reel-pack exports." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const packKey = request.headers.get("idempotency-key") ?? "";
    const jobs = await createReelPackRenderJobs(user.id, organizationId, workspaceId, projectId, packKey);
    return Response.json({ jobs }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Reel-pack exports could not be queued."); }
}

export async function DELETE(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to cancel reel-pack exports." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const jobs = await cancelActiveReelPackJobs(user.id, organizationId, workspaceId, projectId);
    return Response.json({ jobs }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Active reel-pack jobs could not be cancelled."); }
}
