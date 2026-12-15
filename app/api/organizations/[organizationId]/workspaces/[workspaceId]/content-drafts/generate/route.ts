import { generateContentDraftForWorkspace } from "@/features/content-drafts/generation-service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }
) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Please sign in to generate a draft." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    const result = await generateContentDraftForWorkspace(user.id, organizationId, workspaceId, await request.json());
    return Response.json(result, { status: 201 });
  } catch (error) {
    const response = apiError(error, "The draft could not be generated.");
    if (error instanceof Error && error.message.startsWith("No text provider is configured.")) {
      return Response.json({ error: error.message }, { status: 503 });
    }
    return response;
  }
}
