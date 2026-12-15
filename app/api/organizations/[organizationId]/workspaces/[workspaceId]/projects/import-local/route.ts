import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { importLegacyProjectsForWorkspace } from "@/features/projects/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ organizationId: string; workspaceId: string }> }
) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to import projects into a workspace." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const result = await importLegacyProjectsForWorkspace(
      user.id,
      organizationId,
      workspaceId,
      await request.json()
    );
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Local projects could not be imported.");
  }
}
