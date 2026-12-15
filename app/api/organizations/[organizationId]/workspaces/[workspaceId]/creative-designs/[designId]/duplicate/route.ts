import { duplicateCreativeDesign } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; designId: string }> };
export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request); if (originError) return originError;
  try {
    const user = await getRequestUser(request); if (!user) return Response.json({ error: "Sign in to duplicate this creative." }, { status: 401 });
    const { organizationId, workspaceId, designId } = await context.params;
    const design = await duplicateCreativeDesign(user.id, organizationId, workspaceId, designId);
    return Response.json({ design }, { status: 201 });
  } catch (error) { return apiError(error, "The creative could not be duplicated."); }
}
