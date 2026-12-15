import { getWorkspaceAssetContent } from "@/features/assets/workspace-assets";
import { getDesignDocumentForExport } from "@/features/design-studio/service";
import { generateDesignExport } from "@/features/design-studio/exports";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string; documentId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to export this design." }, { status: 401 });
    const { organizationId, workspaceId, documentId } = await context.params;
    const body = await request.json() as { format?: unknown };
    if (typeof body.format !== "string" || !["pdf", "docx", "pptx"].includes(body.format.toLowerCase())) {
      return Response.json({ error: "Choose PDF, DOCX, or PPTX for export." }, { status: 400 });
    }
    const document = await getDesignDocumentForExport(user.id, organizationId, workspaceId, documentId);
    const imageIds = [...new Set(document.pages.flatMap((page) => page.imageAssetIds))];
    const images = await Promise.all(imageIds.map(async (assetId) => {
      const { bytes, asset } = await getWorkspaceAssetContent(user.id, organizationId, workspaceId, assetId);
      if (!asset.mimeType.startsWith("image/")) throw new Error("Only image assets can be embedded in design exports.");
      return { assetId, bytes, mimeType: asset.mimeType };
    }));
    const result = await generateDesignExport(body.format.toLowerCase(), document, images);
    const filename = `${document.title.replace(/[^\p{L}\p{N}._ -]+/gu, "-").trim().replace(/[ .-]+$/g, "") || "design"}.${result.extension}`;
    return new Response(new Uint8Array(result.bytes), {
      status: 200,
      headers: {
        "Content-Type": result.mimeType,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Content-Length": String(result.bytes.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error, "The design export could not be created.");
  }
}
