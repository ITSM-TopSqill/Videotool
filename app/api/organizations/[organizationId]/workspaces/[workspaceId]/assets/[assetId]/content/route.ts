import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { getWorkspaceAssetMetadata } from "@/features/assets/workspace-assets";
import { apiError, getRequestUser } from "@/lib/api-auth";

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view this workspace asset." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await params;
    const { asset, storagePath, size } = await getWorkspaceAssetMetadata(user.id, organizationId, workspaceId, assetId);
    let start = 0; let end = size - 1; let status = 200;
    const range = request.headers.get("range");
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, "Cache-Control": "private, no-store" } });
      if (!match[1]) start = Math.max(0, size - Number(match[2])); else start = Number(match[1]);
      if (match[2]) end = Math.min(size - 1, Number(match[2]));
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, "Cache-Control": "private, no-store" } });
      status = 206;
    }
    const disposition = asset.mimeType.includes("wordprocessingml") || asset.mimeType.includes("presentationml") ? "attachment" : "inline";
    const headers: Record<string, string> = { "Content-Type": asset.mimeType, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes", "Content-Disposition": `${disposition}; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
    if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    return new Response(Readable.toWeb(createReadStream(storagePath, { start, end })) as ReadableStream, { status, headers });
  } catch (error) { return apiError(error, "Workspace asset could not be opened."); }
}
