import { reconcileWorkspaceAssetStorage } from "@/features/assets/reconciliation";
import { apiError, getRequestUser } from "@/lib/api-auth";

export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to reconcile workspace storage." }, { status: 401 });
    const body = await request.json().catch(() => ({})) as { dryRun?: unknown; gracePeriodHours?: unknown };
    if (body.dryRun !== undefined && typeof body.dryRun !== "boolean") return Response.json({ error: "dryRun must be true or false." }, { status: 400 });
    if (body.gracePeriodHours !== undefined && typeof body.gracePeriodHours !== "number") return Response.json({ error: "gracePeriodHours must be a number." }, { status: 400 });
    const { organizationId, workspaceId } = await params;
    const result = await reconcileWorkspaceAssetStorage(user.id, organizationId, workspaceId, { dryRun: body.dryRun as boolean | undefined, gracePeriodHours: body.gracePeriodHours as number | undefined });
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Workspace storage reconciliation could not be completed."); }
}
