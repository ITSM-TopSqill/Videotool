import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { getAcceptanceSample, resolveAcceptanceSamplePath } from "@/features/video-studio/acceptance-samples";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

/** Stream genuine acceptance sample media after tenant membership check. */
export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string; sampleId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to view sample media." }, { status: 401 });
  try {
    const { organizationId, workspaceId, sampleId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const sample = getAcceptanceSample(sampleId);
    if (!sample) throw new Error("Unknown acceptance sample.");
    const filePath = resolveAcceptanceSamplePath(sample);
    const info = await stat(filePath);
    const stream = createReadStream(filePath);
    return new Response(Readable.toWeb(stream) as ReadableStream, {
      status: 200,
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(info.size),
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename="${sample.sampleId}.mp4"`,
      },
    });
  } catch (error) {
    return apiError(error, "Sample media could not be opened.");
  }
}
