import { duplicateDesignDocument } from "@/features/design-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; documentId: string }> }) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to duplicate this design." }, { status: 401 });
    const { organizationId, workspaceId, documentId } = await params;
    const document = await duplicateDesignDocument(user.id, organizationId, workspaceId, documentId);
    return Response.json({ document }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The design could not be duplicated."); }
}
