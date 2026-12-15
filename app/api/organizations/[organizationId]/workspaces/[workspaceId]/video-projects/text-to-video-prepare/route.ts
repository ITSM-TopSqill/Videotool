import { prepareTextToVideoStoryboard } from "@/features/video-studio/text-to-video";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to prepare a Text-to-Video storyboard." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const body = await request.json() as {
      title?: string;
      brief?: string;
      script?: string;
      purpose?: string;
      audience?: string;
      language?: string;
      visualStyle?: string;
      aspectRatio?: string;
      exportResolution?: string;
      durationSeconds?: number;
      brandName?: string;
      primaryColor?: string;
      projectId?: string;
    };
    if (!body.title?.trim() || !body.brief?.trim()) {
      return Response.json({ error: "Title and creative brief are required to prepare Text-to-Video." }, { status: 400 });
    }
    if (!body.aspectRatio || !body.exportResolution || !body.durationSeconds) {
      return Response.json({ error: "Aspect ratio, export resolution, and duration are required." }, { status: 400 });
    }
    const result = await prepareTextToVideoStoryboard(user.id, organizationId, workspaceId, {
      title: body.title,
      brief: body.brief,
      script: body.script,
      purpose: body.purpose,
      audience: body.audience,
      language: body.language,
      visualStyle: body.visualStyle,
      aspectRatio: body.aspectRatio,
      exportResolution: body.exportResolution,
      durationSeconds: body.durationSeconds,
      brandName: body.brandName,
      primaryColor: body.primaryColor,
      projectId: typeof body.projectId === "string" ? body.projectId : undefined,
    });
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Text-to-Video storyboard preparation failed.");
  }
}
