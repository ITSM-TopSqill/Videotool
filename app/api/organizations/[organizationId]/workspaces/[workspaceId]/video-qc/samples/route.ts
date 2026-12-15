import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { listAvailableAcceptanceSamples } from "@/features/video-studio/acceptance-samples";
import { probeExportMedia } from "@/features/video-studio/export-probe";
import { buildLayerCReviewPacket } from "@/features/video-studio/layer-c-review";
import { readExportQcBundle } from "@/features/video-studio/export-qc-store";
import { loadAcceptanceReviewForHash } from "@/features/video-studio/acceptance-review-store";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

/** List genuine acceptance samples + Layer A/B/C status for in-app review. */
export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to view quality samples." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const samples = await listAvailableAcceptanceSamples();
    const items = [];
    for (const sample of samples) {
      if (!sample.available) {
        items.push({
          sampleId: sample.sampleId,
          title: sample.title,
          categoryId: sample.categoryId,
          categoryName: sample.categoryName,
          mediaKind: sample.mediaKind,
          available: false,
          expectedSha256: sample.expectedSha256,
          honesty: sample.honesty,
          qualityVerified: false,
        });
        continue;
      }
      const bytes = await readFile(sample.absolutePath);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const probe = await probeExportMedia({
        filePath: sample.absolutePath,
        requestedDurationSeconds: 2.041667,
        checkpointId: sample.checkpointId,
        seed: sample.seed,
        attentionBackend: sample.attentionBackend,
        photographicI2vSource: sample.photographicI2vSource,
        skipMotionHeuristic: true,
        skipAvSignals: true,
        missingMediaRefs: [],
      });
      const stored = await readExportQcBundle(organizationId, workspaceId, sha256);
      const acceptanceReview = await loadAcceptanceReviewForHash(sample.sampleId, sha256);
      const packet = buildLayerCReviewPacket({
        sampleId: sample.sampleId,
        categoryId: sample.categoryId,
        categoryName: sample.categoryName,
        mediaPath: sample.relativePath,
        mediaKind: sample.mediaKind,
        exportProbe: probe,
        probeExtras: {
          checkpointId: sample.checkpointId,
          seed: sample.seed,
          attentionBackend: sample.attentionBackend,
          photographicI2vSource: sample.photographicI2vSource,
          sha256,
        },
        persistedReview: stored?.layerCReview || acceptanceReview || null,
      });
      items.push({
        sampleId: sample.sampleId,
        title: sample.title,
        categoryId: sample.categoryId,
        categoryName: sample.categoryName,
        mediaKind: sample.mediaKind,
        available: true,
        expectedSha256: sample.expectedSha256,
        measuredSha256: sha256,
        hashMatchesExpected: sha256 === sample.expectedSha256,
        mediaUrl: `samples/${encodeURIComponent(sample.sampleId)}/media`,
        layerA: packet.layerA,
        layerB: packet.layerB,
        humanChecklist: packet.humanChecklist,
        persistedReview: packet.persistedReview,
        qualityVerified: packet.qualityVerified,
        honesty: packet.honesty,
        scorecardStatus: packet.scorecard?.status || null,
      });
    }
    return Response.json({
      items,
      honesty: "Layer C human review required for Quality Verified. Fixture media is permanently ineligible. No results are invented.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Quality samples could not be listed.");
  }
}
