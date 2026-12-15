import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { listWorkspaceAssets } from "@/features/assets/workspace-assets";
import { validateProductionMediaKit } from "@/features/video-studio/media-roles";
import { analyzeSelectedMedia } from "@/features/video-studio/media-understanding";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

/** Honest metadata/manual media understanding — no vision model, no paid API. */
export async function POST(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to analyze workspace media." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const body = await request.json() as { selectedMedia?: unknown };
    const kit = validateProductionMediaKit({ selected: body.selectedMedia || [] });
    if (!kit.selected.length) throw new Error("Select at least one workspace library asset to analyze.");
    const library = await listWorkspaceAssets(user.id, organizationId, workspaceId);
    const allowed = new Set(library.map((asset) => asset.id));
    for (const item of kit.selected) {
      if (!allowed.has(item.assetId)) throw new Error("Selected media must belong to this workspace library.");
    }
    const understanding = analyzeSelectedMedia({
      selected: kit.selected,
      assets: library.map((asset) => ({
        id: asset.id,
        originalName: asset.originalName,
        mimeType: asset.mimeType,
        sizeBytes: asset.sizeBytes,
        description: asset.description,
        tags: asset.tags,
      })),
    });
    return Response.json({
      understanding,
      notice: "Automated vision is unavailable. This report is metadata heuristics plus manual descriptions only.",
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "Media analysis could not be completed.");
  }
}
