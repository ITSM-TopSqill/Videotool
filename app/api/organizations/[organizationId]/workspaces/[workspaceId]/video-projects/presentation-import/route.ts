import { importPresentationAssetAsScenes } from "@/features/video-studio/presentation-import";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to import a presentation." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const body = await request.json() as { presentationAssetId?: string; secondsPerSlide?: number; projectId?: string };
    if (!body.presentationAssetId || typeof body.presentationAssetId !== "string") {
      return Response.json({ error: "Choose a PPTX asset from this workspace." }, { status: 400 });
    }
    const result = await importPresentationAssetAsScenes(user.id, organizationId, workspaceId, body.presentationAssetId, {
      secondsPerSlide: body.secondsPerSlide,
      projectId: typeof body.projectId === "string" ? body.projectId : undefined,
    });
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Presentation import failed.");
  }
}
