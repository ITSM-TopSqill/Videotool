import { resolveLocalRendererStatus } from "@/features/ai-video/local-renderer";
import { listVideoGenerationProviderOptions, resolveConfiguredVideoGenerationStatus } from "@/features/ai-video/provider-registry";
import { researchProviderStatus, resolveSpeechProviderStatus, resolveTranscriptionProviderStatus, speechProviderStatus } from "@/features/ai-media/status";
import { VIDEO_DELIVERY_PRESETS } from "@/features/video-studio/delivery-presets";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to check video provider availability." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const [provider, speechProbe, transcriptionProbe] = await Promise.all([
      resolveLocalRendererStatus(),
      resolveSpeechProviderStatus(),
      resolveTranscriptionProviderStatus(),
    ]);
    return Response.json({
      provider,
      aiGeneration: resolveConfiguredVideoGenerationStatus(),
      providerOptions: listVideoGenerationProviderOptions(),
      speech: speechProviderStatus(),
      speechProbe,
      transcriptionProbe,
      research: researchProviderStatus(),
      deliveryPresets: VIDEO_DELIVERY_PRESETS,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Video provider status could not be loaded."); }
}
