import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { createProjectForWorkspace, listProjectsForWorkspace } from "@/features/projects/service";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view workspace projects." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    return Response.json(await listProjectsForWorkspace(user.id, organizationId, workspaceId), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return apiError(error, "Workspace projects could not be loaded.");
  }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to create a project." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const project = await createProjectForWorkspace(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ project }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "The project could not be created.");
  }
}
