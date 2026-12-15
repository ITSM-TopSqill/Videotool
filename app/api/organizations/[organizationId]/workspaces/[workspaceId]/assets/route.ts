import { listWorkspaceAssets, MAX_WORKSPACE_ASSET_BYTES, saveWorkspaceAsset } from "@/features/assets/workspace-assets";
import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";

type RouteContext = { params: Promise<{ organizationId: string; workspaceId: string }> };

async function boundedFormData(request: Request) {
  if (!request.body) throw new Error("Choose a supported media file to upload.");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_WORKSPACE_ASSET_BYTES + 1024 * 1024) {
        await reader.cancel();
        throw new Error("Uploads must be smaller than 100 MB.");
      }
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
    if (!user) return Response.json({ error: "Sign in to view workspace assets." }, { status: 401 });
    const { organizationId, workspaceId } = await context.params;
    const url = new URL(request.url);
    const projectId = url.searchParams.get("projectId") || undefined;
    const search = url.searchParams.get("search") || undefined;
    const category = url.searchParams.get("category") || undefined;
    const tag = url.searchParams.get("tag") || undefined;
    const sortRaw = url.searchParams.get("sort") || "created_desc";
    const sort = (["created_desc", "created_asc", "name_asc", "name_desc", "size_desc", "size_asc"].includes(sortRaw)
      ? sortRaw
      : "created_desc") as "created_desc" | "created_asc" | "name_asc" | "name_desc" | "size_desc" | "size_asc";
    const assets = await listWorkspaceAssets(user.id, organizationId, workspaceId, projectId, { search, category, tag, sort });
    return Response.json({ assets }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "Workspace assets could not be loaded."); }
}

export async function POST(request: Request, context: RouteContext) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to upload workspace assets." }, { status: 401 });
    if (Number(request.headers.get("content-length") ?? 0) > MAX_WORKSPACE_ASSET_BYTES + 1024 * 1024) return Response.json({ error: "Uploads must be smaller than 100 MB." }, { status: 413 });
    const { organizationId, workspaceId } = await context.params;
    const form = await boundedFormData(request);
    const file = form.get("file");
    if (!(file instanceof File)) return Response.json({ error: "Choose an image, video clip, or audio file." }, { status: 400 });
    const asset = await saveWorkspaceAsset(user.id, organizationId, workspaceId, { bytes: new Uint8Array(await file.arrayBuffer()), originalName: file.name });
    return Response.json({ asset }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return apiError(error, "The workspace asset could not be uploaded."); }
}
