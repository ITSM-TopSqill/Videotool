import { createCreativeDesign, listCreativeDesigns } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view workspace creatives." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    return Response.json({ designs: await listCreativeDesigns(user.id, organizationId, workspaceId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Workspace creatives could not be loaded."); }
}
export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to save a workspace creative." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const design = await createCreativeDesign(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ design }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The creative could not be saved."); }
}
