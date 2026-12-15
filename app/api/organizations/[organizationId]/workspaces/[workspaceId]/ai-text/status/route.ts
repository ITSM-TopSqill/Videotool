import { resolveTextProvider } from "@/features/ai-text/providers";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }
) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Please sign in to check workspace settings." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) =>
      assertWorkspaceMember(tx, user.id, organizationId, workspaceId)
    );
    return Response.json({ provider: resolveTextProvider().status });
  } catch (error) {
    return apiError(error, "Provider status could not be loaded.");
  }
}
