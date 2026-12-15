import { listVideoAssets, MAX_VIDEO_ASSET_BYTES, saveVideoAsset } from "@/features/video-studio/media-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

async function boundedFormData(request: Request): Promise<FormData> {
  if (!request.body) throw new Error("Choose a media file to upload.");
  const limit = MAX_VIDEO_ASSET_BYTES + 1024 * 1024;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new Error("Uploads must be smaller than 100 MB."); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new Request(request.url, { method: "POST", headers: request.headers, body }).formData();
}

export async function GET(request: Request, context: RouteContext) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view media assets." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const projectId = new URL(request.url).searchParams.get("projectId") ?? undefined;
    return Response.json({ assets: await listVideoAssets(user.id, organizationId, workspaceId, projectId) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Media assets could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to upload media." }, { status: 401 });
    const sizeHeader = Number(request.headers.get("content-length") ?? 0);
    if (sizeHeader > MAX_VIDEO_ASSET_BYTES + 1024 * 1024) return Response.json({ error: "Uploads must be smaller than 100 MB." }, { status: 413 });
    const { organizationId, workspaceId } = await context.params;
    const form = await boundedFormData(request);
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose an image, video clip, or audio file." }, { status: 400 });
    const projectId = form.get("projectId");
    if (projectId !== null && typeof projectId !== "string") return Response.json({ error: "Invalid project selection." }, { status: 400 });
    const asset = await saveVideoAsset(user.id, organizationId, workspaceId, { bytes: new Uint8Array(await file.arrayBuffer()), originalName: file.name, ...(projectId ? { projectId } : {}) });
    return Response.json({ asset }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The media file could not be uploaded."); }
}
