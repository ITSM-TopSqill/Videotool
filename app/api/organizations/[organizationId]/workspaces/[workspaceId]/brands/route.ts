import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { createWorkspaceBrand, listWorkspaceBrands } from "@/features/brands/service";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view workspace brands." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const brands = await listWorkspaceBrands(user.id, organizationId, workspaceId);
    return Response.json({ brands }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Workspace brands could not be loaded.");
  }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to create a brand." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const brand = await createWorkspaceBrand(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ brand }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "The brand could not be created.");
  }
}
