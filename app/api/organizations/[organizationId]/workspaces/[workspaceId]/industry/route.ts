import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { updateWorkspaceIndustry } from "@/features/accounts/service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ organizationId: string; workspaceId: string }> }
) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to change workspace settings." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const body = await request.json();
    const industry = await updateWorkspaceIndustry(user.id, organizationId, workspaceId, body);
    return Response.json({ industry });
  } catch (error) {
    return apiError(error, "The workspace settings could not be changed.");
  }
}
