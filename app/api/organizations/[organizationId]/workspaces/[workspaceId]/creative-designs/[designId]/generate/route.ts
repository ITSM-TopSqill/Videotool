import { randomUUID } from "node:crypto";
import { createCreativeImageGenerationJob } from "@/features/creative-studio/service";
import { resolveImageProviderStatus } from "@/features/ai-image/providers";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; designId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to generate images." }, { status: 401 });
    const provider = await resolveImageProviderStatus();
    if (!provider.available) return Response.json({ error: provider.message }, { status: 503 });
    const body = await request.json() as { variations?: unknown };
    const variations = body.variations === undefined ? 1 : Number(body.variations);
    if (!Number.isInteger(variations) || variations < 1 || variations > 4) return Response.json({ error: "Choose between one and four image variations." }, { status: 400 });
    const { organizationId, workspaceId, designId } = await context.params;
    const idempotencyKey = request.headers.get("Idempotency-Key") ?? randomUUID();
    const job = await createCreativeImageGenerationJob(user.id, organizationId, workspaceId, designId, variations, idempotencyKey, provider.supportsImageToImage);
    return Response.json({ job }, { status: 202, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Image generation could not be queued.");
  }
}
