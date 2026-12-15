import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { evaluateCategoryScorecard, listActiveCategoryScorecardTemplates, summarizeScorecardByLayer, type ProbeEvidence } from "@/features/video-studio/quality-scorecards";
import { probeExportMedia } from "@/features/video-studio/export-probe";
import { resolveVideoAssetFilePath } from "@/features/video-studio/media-assets";
import { getVideoProductionCategory } from "@/features/video-studio/production-categories";
import { buildCategoryCriteriaMatrix } from "@/features/video-studio/category-criteria";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

/**
 * Evaluate a category quality scorecard from measured/human probe evidence.
 * Optional exportAssetId runs ffprobe on a workspace library file (technical gates only).
 * Never invents visual scores — incomplete human gates stay not_evaluated.
 */
export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to view quality scorecards." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    return Response.json({
      templates: listActiveCategoryScorecardTemplates(),
      criteriaMatrix: buildCategoryCriteriaMatrix(),
      layers: {
        A_technical: "Automated technical validation (codec, dims, fps, duration, hash, streams).",
        B_av_signals: "Automated visual/audio quality signals (black/freeze/silence/clip/sync heuristics).",
        C_human: "Human quality assessment — never invented from metadata alone.",
      },
      honesty: "Quality Verified requires measured/human evidence per sample. Templates alone are not verification. Fixture/synthetic scores are forbidden.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Quality scorecard templates could not be loaded.");
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to evaluate a quality scorecard." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    const body = await request.json() as {
      categoryId?: string;
      probe?: ProbeEvidence;
      exportAssetId?: string;
      requestedDurationSeconds?: number;
      skipMotionHeuristic?: boolean;
      markAsFixture?: boolean;
    };
    if (body.markAsFixture) {
      throw new Error("Fixture media cannot be submitted for professional quality verification.");
    }
    const categoryId = (body.categoryId || "").trim();
    if (!categoryId) throw new Error("Choose a production category for the scorecard.");
    const category = getVideoProductionCategory(categoryId);
    if (!category) throw new Error("Unknown production category.");

    let exportProbe = null as Awaited<ReturnType<typeof probeExportMedia>> | null;
    let probe: ProbeEvidence = { ...(body.probe || {}) };

    if (body.exportAssetId) {
      const asset = await withTenantContext({ userId: user.id, organizationId }, async (tx) => {
        await assertWorkspaceMember(tx, user.id, organizationId, workspaceId);
        return tx.videoAsset.findFirst({
          where: {
            id: body.exportAssetId,
            organizationId,
            workspaceId,
            isCurrent: true,
            archivedAt: null,
          },
          select: { id: true, storageKey: true, mimeType: true, category: true },
        });
      });
      if (!asset) throw new Error("Export asset was not found in this workspace library.");
      if (!asset.mimeType.startsWith("video/") && !asset.mimeType.startsWith("audio/")) {
        throw new Error("Scorecard export probing supports video or audio library assets only.");
      }
      const filePath = resolveVideoAssetFilePath(asset.storageKey);
      exportProbe = await probeExportMedia({
        filePath,
        requestedDurationSeconds: body.requestedDurationSeconds,
        skipMotionHeuristic: Boolean(body.skipMotionHeuristic),
      });
      probe = { ...probe, ...exportProbe.probe };
    } else {
      await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    }

    const scorecard = evaluateCategoryScorecard({
      categoryId,
      categoryName: category.name,
      probe,
      deferred: category.status === "deferred",
    });
    return Response.json({
      scorecard,
      layerSummary: summarizeScorecardByLayer(scorecard.gates),
      exportProbe,
      notice: scorecard.status === "quality_verified"
        ? "This sample meets required gates with the supplied evidence. Category-wide Quality Verified still needs representative packs and human review."
        : scorecard.summary,
      honesty: exportProbe?.honesty || "Layer A/B automation is never sufficient for Quality Verified. Layer C human assessment remains separate.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Quality scorecard could not be evaluated.");
  }
}
