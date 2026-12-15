import { listVideoUsageEvents, summarizeVideoUsage } from "@/features/video-studio/usage";
import { resolveConfiguredVideoGenerationStatus } from "@/features/ai-video/provider-registry";
import { resolveSpeechProviderStatus, resolveTranscriptionProviderStatus, researchProviderStatus, speechProviderStatus } from "@/features/ai-media/status";
import { apiError, getRequestUser } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view video usage." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const events = await listVideoUsageEvents(user.id, organizationId, workspaceId);
    const [speechProbe, transcriptionProbe] = await Promise.all([
      resolveSpeechProviderStatus(),
      resolveTranscriptionProviderStatus(),
    ]);
    return Response.json({
      events,
      summary: summarizeVideoUsage(events),
      providers: {
        speech: speechProviderStatus(),
        speechProbe,
        transcriptionProbe,
        research: researchProviderStatus(),
        aiGeneration: resolveConfiguredVideoGenerationStatus(),
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Usage history could not be loaded.");
  }
}
