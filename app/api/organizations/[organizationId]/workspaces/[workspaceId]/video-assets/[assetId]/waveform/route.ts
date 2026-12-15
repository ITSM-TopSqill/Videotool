import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { resolveVideoAssetFilePath } from "@/features/video-studio/media-assets";
import { generateWaveformPeaks } from "@/features/video-studio/waveform";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

/**
 * Generate waveform peaks for timeline scrubbing from a workspace audio/video asset.
 * Tenant-authorized. Labels synthetic fallbacks honestly (inside generateWaveformPeaks).
 */
export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to load waveforms." }, { status: 401 });
  try {
    const { organizationId, workspaceId, assetId } = await params;
    const url = new URL(request.url);
    const buckets = Math.max(8, Math.min(512, Number(url.searchParams.get("buckets") || 120) || 120));
    const asset = await withTenantContext({ userId: user.id, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, user.id, organizationId, workspaceId);
      return tx.videoAsset.findFirst({
        where: {
          id: assetId,
          organizationId,
          workspaceId,
          isCurrent: true,
          archivedAt: null,
        },
        select: { id: true, storageKey: true, mimeType: true, originalName: true },
      });
    });
    if (!asset) throw new Error("Media asset was not found in this workspace library.");
    if (!asset.mimeType.startsWith("audio/") && !asset.mimeType.startsWith("video/")) {
      throw new Error("Waveforms require an audio or video library asset.");
    }
    const filePath = resolveVideoAssetFilePath(asset.storageKey);
    const peaks = await generateWaveformPeaks({
      filePath,
      assetId: asset.id,
      buckets,
    });
    return Response.json({
      assetId: asset.id,
      originalName: asset.originalName,
      waveform: peaks,
      honesty: peaks.honesty,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Waveform could not be generated.");
  }
}
