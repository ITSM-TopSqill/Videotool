import { importDocxAsBrochure } from "@/features/design-studio/service";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to import a workspace document." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || !("assetId" in body) || typeof body.assetId !== "string") return Response.json({ error: "Choose a DOCX source asset." }, { status: 400 });
    const document = await importDocxAsBrochure(user.id, organizationId, workspaceId, body.assetId);
    return Response.json({ document }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "The DOCX could not be imported into a brochure.");
  }
}
