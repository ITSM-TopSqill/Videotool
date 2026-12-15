import { buildImageToVideoScenes, listImageToVideoAiModelCandidates, listImageToVideoCameraOptions } from "@/features/video-studio/image-to-video";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET() {
  return Response.json({
    cameraOptions: listImageToVideoCameraOptions(),
    aiModelCandidates: listImageToVideoAiModelCandidates(),
    aiMotionAvailable: false,
    message: "Conventional still-image assembly is available. AI motion adapters are installed but blocked until VIDEO_AI_PROVIDER_APPROVED and weights/API spend are approved. No Ken Burns path is labeled as AI.",
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to prepare Image-to-Video." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    void organizationId;
    void workspaceId;
    const body = await request.json() as {
      imageAssetIds?: string[];
      prompt?: string;
      negativePrompt?: string;
      motionDescription?: string;
      cameraMovement?: string;
      subjectPreservation?: "off" | "balanced" | "strict";
      visualConsistency?: "off" | "balanced" | "strict";
      secondsPerImage?: number;
      title?: string;
      aspectRatio?: string;
      exportResolution?: string;
      durationSeconds?: number;
    };
    if (!Array.isArray(body.imageAssetIds) || !body.prompt?.trim() || !body.aspectRatio || !body.exportResolution) {
      return Response.json({ error: "Images, prompt, aspect ratio, and export resolution are required." }, { status: 400 });
    }
    const result = buildImageToVideoScenes({
      imageAssetIds: body.imageAssetIds,
      prompt: body.prompt,
      negativePrompt: body.negativePrompt,
      motionDescription: body.motionDescription,
      cameraMovement: body.cameraMovement,
      subjectPreservation: body.subjectPreservation,
      visualConsistency: body.visualConsistency,
      secondsPerImage: body.secondsPerImage,
      title: body.title,
      aspectRatio: body.aspectRatio,
      exportResolution: body.exportResolution,
      durationSeconds: body.durationSeconds,
    });
    return Response.json({
      ...result,
      aiMotionExecuted: false,
      aiMotionBlockedReason: "AI Image-to-Video motion requires an approved generative backend (GPU + open weights, or optional paid adapter). Conventional still assembly completed only.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Image-to-Video preparation failed.");
  }
}
