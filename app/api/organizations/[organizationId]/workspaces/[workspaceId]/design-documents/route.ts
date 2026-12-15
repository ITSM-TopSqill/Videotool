import { createDesignDocument, listDesignDocuments } from "@/features/design-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view workspace designs." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const documents = await listDesignDocuments(user.id, organizationId, workspaceId);
    return Response.json({ documents }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Workspace designs could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to save a design." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const document = await createDesignDocument(user.id, organizationId, workspaceId, await request.json());
    return Response.json({ document }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The design could not be saved."); }
}
