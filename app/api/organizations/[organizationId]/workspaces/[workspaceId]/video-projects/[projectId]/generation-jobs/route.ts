import { createVideoGenerationJob, listVideoGenerationJobs } from "@/features/video-studio/generation-jobs";
import { listVideoGenerationProviderOptions, resolveConfiguredVideoGenerationStatus } from "@/features/ai-video/provider-registry";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; projectId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view AI generation jobs." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const jobs = await listVideoGenerationJobs(user.id, organizationId, workspaceId, projectId);
    return Response.json({ jobs, aiGeneration: resolveConfiguredVideoGenerationStatus(), providerOptions: listVideoGenerationProviderOptions() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Generation jobs could not be listed.");
  }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to request AI video generation." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const body = await request.json() as {
      mode?: string;
      prompt?: string;
      sourceAssetIds?: string[];
      aspectRatio?: string;
      exportResolution?: string;
      durationSeconds?: number;
      language?: string;
      providerId?: string | null;
    };
    const idempotencyKey = request.headers.get("idempotency-key") ?? "";
    const job = await createVideoGenerationJob(user.id, organizationId, workspaceId, projectId, idempotencyKey, {
      mode: body.mode as never,
      prompt: body.prompt ?? "",
      sourceAssetIds: body.sourceAssetIds,
      aspectRatio: body.aspectRatio ?? "9:16",
      exportResolution: body.exportResolution ?? "HD",
      durationSeconds: body.durationSeconds ?? 5,
      language: body.language,
      providerId: body.providerId,
    });
    return Response.json({ job, aiGeneration: resolveConfiguredVideoGenerationStatus(process.env, fetch, body.providerId), providerOptions: listVideoGenerationProviderOptions() }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "A generation request could not be created.");
  }
}
