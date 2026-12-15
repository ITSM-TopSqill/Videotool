import { listVideoProjects, saveVideoProject } from "@/features/video-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view video projects." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    return Response.json({ projects: await listVideoProjects(user.id, organizationId, workspaceId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Video projects could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to save a video project." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const project = await saveVideoProject(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ project }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The video project could not be saved."); }
}
