import { addCreativeOutputAsset } from "@/features/creative-studio/service";
import { saveWorkspaceAsset } from "@/features/assets/workspace-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; designId: string }> };
export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request); if (originError) return originError;
  try {
    const user = await getRequestUser(request); if (!user) return Response.json({ error: "Sign in to save this export." }, { status: 401 });
    const { organizationId, workspaceId, designId } = await context.params;
    const form = await request.formData(); const file = form.get("file");
    if (!(file instanceof File) || file.type !== "image/png" || file.size < 24 || file.size > 50 * 1024 * 1024) return Response.json({ error: "Export must be a valid PNG under 50 MB." }, { status: 400 });
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes[0] !== 0x89 || Buffer.from(bytes.subarray(1, 4)).toString() !== "PNG" || Buffer.from(bytes.subarray(12, 16)).toString() !== "IHDR" || bytes.length < 24) return Response.json({ error: "The exported image failed PNG validation." }, { status: 400 });
    const dimensions = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dimensions.getUint32(16) < 1 || dimensions.getUint32(20) < 1 || dimensions.getUint32(16) > 4096 || dimensions.getUint32(20) > 4096) return Response.json({ error: "The exported image dimensions are unsupported." }, { status: 400 });
    const asset = await saveWorkspaceAsset(user.id, organizationId, workspaceId, { bytes, originalName: `${designId}-creative.png`, description: "Locally composed Creative Studio export", tags: ["creative-export"] });
    const design = await addCreativeOutputAsset(user.id, organizationId, workspaceId, designId, asset.id);
    return Response.json({ asset, design }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The export could not be saved."); }
}
