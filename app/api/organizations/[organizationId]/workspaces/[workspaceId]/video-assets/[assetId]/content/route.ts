import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { getVideoAssetMetadata } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser } from "@/lib/api-auth";

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; assetId: string }> }) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view this media asset." }, { status: 401 });
    const { organizationId, workspaceId, assetId } = await params;
    const { asset, storagePath, size } = await getVideoAssetMetadata(user.id, organizationId, workspaceId, assetId);
    const range = request.headers.get("range");
    let start = 0; let end = size - 1; let status = 200;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, "Cache-Control": "private, no-store" } });
      if (!match[1]) { const suffix = Number(match[2]); start = Math.max(0, size - suffix); }
      else start = Number(match[1]);
      if (match[2]) end = Math.min(size - 1, Number(match[2]));
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}`, "Cache-Control": "private, no-store" } });
      status = 206;
    }
    const headers: Record<string, string> = {
      "Content-Type": asset.mimeType, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes",
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(asset.originalName)}`,
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    };
    if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
    const stream = createReadStream(storagePath, { start, end });
    return new Response(Readable.toWeb(stream) as ReadableStream, { status, headers });
  } catch (error) { return apiError(error, "Media asset could not be opened."); }
}
