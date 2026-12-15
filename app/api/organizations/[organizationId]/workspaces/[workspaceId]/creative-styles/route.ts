import { createCreativeBrandStyle, listCreativeBrandStyles } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view reusable styles." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const styles = await listCreativeBrandStyles(user.id, organizationId, workspaceId);
    return Response.json({ styles }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Reusable styles could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to save a reusable style." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const style = await createCreativeBrandStyle(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ style }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Reusable style could not be saved."); }
}
