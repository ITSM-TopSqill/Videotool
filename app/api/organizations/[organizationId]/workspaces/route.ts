import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { createWorkspaceForUser } from "@/features/accounts/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ organizationId: string }> }
) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to add a workspace." }, { status: 401 });
    const { organizationId } = await context.params;
    const body = await request.json();
    const workspace = await createWorkspaceForUser(user.id, organizationId, body.name);
    return Response.json({ workspace }, { status: 201 });
  } catch (error) {
    return apiError(error, "The workspace could not be created.");
  }
}
