import { listCreativeDesigns } from "@/features/creative-studio/service";
import { resolveImageProviderStatus } from "@/features/ai-image/providers";
import { apiError, getRequestUser } from "@/lib/api-auth";
type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };
export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request); if (!user) return Response.json({ error: "Sign in to check image generation." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    await listCreativeDesigns(user.id, organizationId, workspaceId);
    return Response.json({ provider: await resolveImageProviderStatus() }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Image provider status could not be checked."); }
}
