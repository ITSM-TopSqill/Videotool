import { enhanceVideoWithConventionalFfmpeg, describeVideoEnhancementPaths } from "@/features/video-studio/video-enhancement";
import { getVideoAssetContent, saveVideoAsset } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

export async function GET() {
  return Response.json(describeVideoEnhancementPaths(), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to run conventional enhancement." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const body = await request.json() as {
      sourceAssetId?: string;
      projectId?: string;
      targetLongEdge?: number;
      denoise?: boolean;
      interpolateToFps?: number | null;
    };
    if (!body.sourceAssetId) return Response.json({ error: "Choose a workspace video asset to enhance." }, { status: 400 });
    const source = await getVideoAssetContent(user.id, organizationId, workspaceId, body.sourceAssetId);
    if (!source.asset.mimeType.startsWith("video/")) {
      return Response.json({ error: "Conventional enhancement requires a video asset." }, { status: 400 });
    }
    const tempRoot = await mkdtemp(path.join(os.tmpdir(), "uas-enhance-"));
    try {
      const inputPath = path.join(tempRoot, "input.mp4");
      const outputPath = path.join(tempRoot, "enhanced.mp4");
      const { writeFile } = await import("node:fs/promises");
      await writeFile(inputPath, source.bytes);
      const enhanced = await enhanceVideoWithConventionalFfmpeg({
        inputPath,
        outputPath,
        targetLongEdge: body.targetLongEdge,
        denoise: body.denoise,
        interpolateToFps: body.interpolateToFps ?? null,
      });
      const bytes = await readFile(enhanced.outputPath);
      const uploaded = await saveVideoAsset(user.id, organizationId, workspaceId, {
        bytes,
        originalName: `enhanced-${source.asset.originalName.replace(/\.[^.]+$/, "")}.mp4`,
        description: enhanced.disclaimer,
        tags: ["conventional-enhancement", "not-ai"],
        ...(body.projectId ? { projectId: body.projectId } : {}),
      });
      return Response.json({
        asset: uploaded,
        assemblyKind: enhanced.assemblyKind,
        disclaimer: enhanced.disclaimer,
        filtersApplied: enhanced.filtersApplied,
        aiEnhancementExecuted: false,
      }, { headers: { "Cache-Control": "private, no-store" } });
    } finally {
      await rm(tempRoot, { recursive: true, force: true });
    }
  } catch (error) {
    return apiError(error, "Conventional enhancement failed.");
  }
}
