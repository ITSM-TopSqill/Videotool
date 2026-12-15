import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { getAcceptanceSample, resolveAcceptanceSamplePath } from "@/features/video-studio/acceptance-samples";
import { probeExportMedia } from "@/features/video-studio/export-probe";
import {
  buildLayerCReviewPacket,
  submitLayerCReview,
  validateChecklistItems,
  type LayerCReviewDecision,
} from "@/features/video-studio/layer-c-review";
import { buildQcBundleFromProbe, readExportQcBundle, writeExportQcBundle } from "@/features/video-studio/export-qc-store";
import { writeAcceptanceSampleReview } from "@/features/video-studio/acceptance-review-store";
import { resolveVideoAssetFilePath } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to view QC reviews." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const sha256 = new URL(request.url).searchParams.get("sha256")?.trim() || "";
    if (!/^[0-9a-f]{64}$/i.test(sha256)) throw new Error("Provide export sha256 to load a QC review.");
    const bundle = await readExportQcBundle(organizationId, workspaceId, sha256);
    return Response.json({ bundle, honesty: "Reviews are bound to SHA-256. Hash changes invalidate Quality Verified." }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "QC review could not be loaded.");
  }
}

/**
 * Submit Layer C human review for an acceptance sample or workspace export asset.
 * Never invents results — requires explicit checklist + evidence + reviewer identity.
 */
export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to submit a Layer C review." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const body = await request.json() as {
      sampleId?: string;
      exportAssetId?: string;
      categoryId?: string;
      checklist?: unknown;
      evidenceNotes?: string;
      reviewedBy?: string;
      requestedDecision?: LayerCReviewDecision;
      markAsFixture?: boolean;
    };
    if (body.markAsFixture) throw new Error("Fixture media cannot be submitted for Quality Verified.");

    const checklist = validateChecklistItems(body.checklist);
    const evidenceNotes = typeof body.evidenceNotes === "string" ? body.evidenceNotes : "";
    const reviewedBy = typeof body.reviewedBy === "string" && body.reviewedBy.trim()
      ? body.reviewedBy.trim()
      : (user.name || user.email || user.id);
    const requestedDecision = body.requestedDecision === "approve" || body.requestedDecision === "reject" || body.requestedDecision === "incomplete"
      ? body.requestedDecision
      : "incomplete";

    let sampleId = (body.sampleId || "").trim();
    let mediaKind: "owned-wan-t2v" | "owned-wan-i2v" | "conventional-ffmpeg" | "fixture-lavfi" | "other" = "other";
    let categoryId = (body.categoryId || "").trim();
    let filePath = "";
    let exportAssetId: string | null = body.exportAssetId || null;
    let checkpointId: string | undefined;
    let seed: number | null | undefined;
    let attentionBackend: string | undefined;
    let photographicI2vSource: boolean | null | undefined;

    if (sampleId) {
      const sample = getAcceptanceSample(sampleId);
      if (!sample) throw new Error("Unknown acceptance sample.");
      mediaKind = sample.mediaKind;
      categoryId = categoryId || sample.categoryId;
      filePath = resolveAcceptanceSamplePath(sample);
      checkpointId = sample.checkpointId;
      seed = sample.seed;
      attentionBackend = sample.attentionBackend;
      photographicI2vSource = sample.photographicI2vSource;
    } else if (exportAssetId) {
      const asset = await withTenantContext({ userId: user.id, organizationId }, async (tx) => {
        await assertWorkspaceMember(tx, user.id, organizationId, workspaceId);
        return tx.videoAsset.findFirst({
          where: { id: exportAssetId!, organizationId, workspaceId, isCurrent: true, archivedAt: null },
          select: { id: true, storageKey: true, mimeType: true, checksumSha256: true },
        });
      });
      if (!asset) throw new Error("Export asset was not found in this workspace.");
      if (!asset.mimeType.startsWith("video/")) throw new Error("Layer C reviews require a video export asset.");
      filePath = resolveVideoAssetFilePath(asset.storageKey);
      sampleId = `export-${asset.id}`;
      mediaKind = "conventional-ffmpeg";
      categoryId = categoryId || "custom-production";
    } else {
      throw new Error("Provide sampleId (acceptance) or exportAssetId (workspace export).");
    }
    if (!categoryId) throw new Error("categoryId is required.");

    const probe = await probeExportMedia({
      filePath,
      checkpointId,
      seed,
      attentionBackend,
      photographicI2vSource,
      skipMotionHeuristic: true,
      skipAvSignals: false,
      missingMediaRefs: [],
    });

    const review = submitLayerCReview({
      sampleId,
      categoryId,
      mediaKind,
      exportSha256: probe.sha256,
      currentExportSha256: probe.sha256,
      exportAssetId,
      checklist,
      evidenceNotes,
      reviewedBy,
      requestedDecision,
    });

    const bundle = await writeExportQcBundle(buildQcBundleFromProbe({
      organizationId,
      workspaceId,
      sampleId,
      exportAssetId,
      probe,
      layerCReview: review,
    }));
    // Acceptance catalog samples also write to the shared Layer C store (no spend path).
    if (getAcceptanceSample(sampleId)) {
      await writeAcceptanceSampleReview(review);
    }

    const packet = buildLayerCReviewPacket({
      sampleId,
      categoryId,
      mediaPath: filePath,
      mediaKind,
      exportProbe: probe,
      probeExtras: { checkpointId, seed, attentionBackend, photographicI2vSource },
      persistedReview: review,
    });

    return Response.json({
      review,
      bundle,
      packet,
      notice: review.qualityVerified
        ? "Sample Quality Verified for this SHA-256 only after human Layer C approval."
        : `Review recorded as ${review.decision}. Quality Verified remains locked.`,
      honesty: "Failed or incomplete reviews cannot unlock Quality Verified. Hash changes invalidate prior approval.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Layer C review could not be saved.");
  }
}
