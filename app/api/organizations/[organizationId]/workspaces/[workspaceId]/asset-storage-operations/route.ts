import { listStorageOperations } from "@/features/assets/storage-operations";
import { apiError, getRequestUser } from "@/lib/api-auth";

const states = ["PENDING", "PROCESSING", "COMPLETED", "FAILED"] as const;

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view storage operations." }, { status: 401 });
    const { organizationId, workspaceId } = await params;
    const value = new URL(request.url).searchParams.get("status");
    if (value && !states.includes(value as typeof states[number])) return Response.json({ error: "Unsupported operation status." }, { status: 400 });
    return Response.json({ operations: await listStorageOperations(user.id, organizationId, workspaceId, value as typeof states[number] | undefined) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Storage operations could not be loaded."); }
}
