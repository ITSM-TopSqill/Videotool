import { getWorkspaceVideoProject } from "@/features/video-studio/service";
import { buildSrtFromScenes, buildWebVttFromScenes } from "@/features/video-studio/caption-export";
import { apiError, getRequestUser } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; projectId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to download captions." }, { status: 401 });
    const { organizationId, workspaceId, projectId } = await context.params;
    const project = await getWorkspaceVideoProject(user.id, organizationId, workspaceId, projectId);
    if (!project) return Response.json({ error: "Video project not found in this workspace." }, { status: 404 });
    const format = new URL(request.url).searchParams.get("format") === "srt" ? "srt" : "vtt";
    const body = format === "srt" ? buildSrtFromScenes(project.scenes) : buildWebVttFromScenes(project.scenes);
    const filename = `${project.title.replace(/[^\w.-]+/g, "_").slice(0, 60) || "captions"}.${format}`;
    return new Response(body, {
      headers: {
        "Content-Type": format === "srt" ? "application/x-subrip; charset=utf-8" : "text/vtt; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return apiError(error, "Captions could not be exported.");
  }
}
