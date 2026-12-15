import { createWorkspaceTemplate, listWorkspaceTemplates } from "@/features/templates/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view workspace templates." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const rawKind = new URL(request.url).searchParams.get("kind")?.toUpperCase();
    const kind = rawKind === "CREATIVE" || rawKind === "DOCUMENT" ? rawKind : undefined;
    const templates = await listWorkspaceTemplates(user.id, organizationId, workspaceId, kind);
    return Response.json({ templates }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Workspace templates could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to save a workspace template." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const template = await createWorkspaceTemplate(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ template }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Workspace template could not be saved."); }
}
