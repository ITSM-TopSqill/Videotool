import { createCreativeLayoutVariations } from "@/features/creative-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; designId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to create creative variations." }, { status: 401 });
    const { organizationId, workspaceId, designId } = await context.params;
    const designs = await createCreativeLayoutVariations(user.id, organizationId, workspaceId, designId);
    return Response.json({ designs }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Creative layout variations could not be created.");
  }
}
