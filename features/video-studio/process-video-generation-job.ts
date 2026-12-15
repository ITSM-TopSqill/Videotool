import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { withTenantContext } from "@/lib/tenant-context";
import { discoverVideoGenerationProvider } from "@/features/ai-video/provider-registry";
import { isApproved } from "@/features/ai-video/adapters/approval";
import { persistAiGenerationExport, resolveVideoAssetFilePath } from "@/features/video-studio/media-assets";
import { settleVideoUsageForJob } from "./usage";
import type { VideoAspectRatio, VideoGenerationMode, VideoResolution } from "@/features/ai-video/types";
import { parseImageToVideoGenerationPrompt } from "@/features/video-studio/image-to-video";
import { parseTextToVideoGenerationPrompt } from "@/features/video-studio/text-to-video-prompt";
import { parseVideoToVideoGenerationPrompt } from "@/features/video-studio/video-to-video";

export type ClaimedGenerationJob = {
  id: string;
  organization_id: string;
  workspace_id: string;
  video_project_id: string;
  requested_by_user_id: string;
  mode: string;
  prompt: string;
  source_asset_ids: string[];
  aspect_ratio: string;
  export_resolution: string;
  duration_seconds: number;
  language: string;
  provider_job_id: string | null;
  provider_id?: string | null;
  attempt_count: number;
  max_attempts: number;
  cancel_requested_at?: Date | string | null;
};

async function collectBytes(stream: AsyncIterable<Uint8Array>) {
  const chunks: Uint8Array[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

async function wasCancelRequested(job: ClaimedGenerationJob) {
  if (job.cancel_requested_at) return true;
  return withTenantContext({ userId: job.requested_by_user_id, organizationId: job.organization_id }, async (tx) => {
    const row = await tx.videoGenerationJob.findFirst({
      where: { id: job.id, organizationId: job.organization_id },
      select: { cancelRequestedAt: true },
    });
    return Boolean(row?.cancelRequestedAt);
  });
}

/** Processes one AI generation job through the configured replaceable provider. Never invents media. */
export async function processVideoGenerationJob(job: ClaimedGenerationJob) {
  if (!isApproved("VIDEO_AI_PROVIDER_APPROVED")) {
    await markGenerationJob(job, {
      status: "WAITING_FOR_PROVIDER",
      errorMessage: "VIDEO_AI_PROVIDER_APPROVED is not true. No provider call was made.",
      finished: true,
    });
    return { status: "WAITING_FOR_PROVIDER" as const };
  }
  const provider = discoverVideoGenerationProvider(process.env, fetch, job.provider_id);
  if (!provider) {
    await markGenerationJob(job, { status: "WAITING_FOR_PROVIDER", errorMessage: "No AI video provider adapter is configured.", finished: true });
    return { status: "WAITING_FOR_PROVIDER" as const };
  }

  const ownerContext = { ownerId: job.organization_id };

  try {
    let providerJobId = job.provider_job_id;
    if (!providerJobId) {
      const sourceUris = await resolveSourceUris(job, provider.id);
      const i2v = job.mode === "IMAGE_TO_VIDEO" || job.mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO"
        ? parseImageToVideoGenerationPrompt(job.prompt)
        : null;
      const t2v = job.mode === "TEXT_TO_VIDEO" ? parseTextToVideoGenerationPrompt(job.prompt) : null;
      const v2v = job.mode === "VIDEO_TO_VIDEO" || job.mode === "VIDEO_ENHANCEMENT" || job.mode === "CLIP_TO_VIDEO"
        ? parseVideoToVideoGenerationPrompt(job.prompt)
        : null;
      const cappedDuration = Math.min(
        job.duration_seconds,
        Math.max(1, provider.capabilities.maxDurationSeconds || job.duration_seconds),
      );
      const submitted = await provider.submit({
        mode: job.mode as VideoGenerationMode,
        prompt: job.prompt,
        durationSeconds: cappedDuration,
        aspectRatio: job.aspect_ratio as VideoAspectRatio,
        resolution: job.export_resolution as VideoResolution,
        language: job.language,
        sourceAssetIds: sourceUris,
        idempotencyKey: job.id,
        ownerId: job.organization_id,
        ...(i2v ? {
          negativePrompt: i2v.negativePrompt,
          motionDescription: i2v.motionDescription,
          cameraMovement: i2v.cameraMovement,
          subjectPreservation: i2v.subjectPreservation,
          visualConsistency: i2v.visualConsistency,
          sourceImageUrl: sourceUris[0],
        } : {}),
        ...(t2v ? {
          negativePrompt: t2v.negativePrompt,
          cameraMovement: t2v.cameraMovement,
        } : {}),
        ...(v2v ? {
          negativePrompt: v2v.negativePrompt,
        } : {}),
      });
      providerJobId = submitted.providerJobId;
      await markGenerationJob(job, { status: "RUNNING", providerJobId, progress: 5 });
    }

    let succeeded = false;
    for (let poll = 0; poll < 120; poll++) {
      if (await wasCancelRequested(job)) {
        await provider.cancel(providerJobId, ownerContext).catch(() => undefined);
        await markGenerationJob(job, { status: "CANCELLED", progress: 0, errorMessage: "Cancelled by user.", finished: true });
        await settleVideoUsageForJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, "CANCELLED", "Cancelled during provider poll.");
        return { status: "CANCELLED" as const };
      }
      const snapshot = await provider.getJob(providerJobId, ownerContext);
      await markGenerationJob(job, {
        status: snapshot.state === "SUCCEEDED" ? "RUNNING" : snapshot.state === "FAILED" ? "FAILED" : snapshot.state === "CANCELLED" ? "CANCELLED" : "RUNNING",
        progress: snapshot.progress ?? Math.min(95, 5 + poll),
        errorMessage: snapshot.safeMessage ?? null,
        finished: snapshot.state === "FAILED" || snapshot.state === "CANCELLED",
      });
      if (snapshot.state === "SUCCEEDED") {
        succeeded = true;
        break;
      }
      if (snapshot.state === "FAILED" || snapshot.state === "CANCELLED") {
        await settleVideoUsageForJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, snapshot.state === "CANCELLED" ? "CANCELLED" : "REFUNDED", snapshot.safeMessage);
        return { status: snapshot.state };
      }
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
    if (!succeeded) {
      throw new Error("Provider job did not reach SUCCEEDED before the poll limit. No output was imported.");
    }

    const bytes = await collectBytes(await provider.readOutput(providerJobId, ownerContext));
    if (!bytes.length) throw new Error("Provider returned an empty video payload.");
    const tempDir = path.join(process.cwd(), ".local-media", "ai-generation-staging", job.id);
    await mkdir(tempDir, { recursive: true });
    const outputPath = path.join(tempDir, "provider-output.mp4");
    await writeFile(outputPath, bytes);
    const exportAsset = await persistAiGenerationExport(
      job.requested_by_user_id,
      job.organization_id,
      job.workspace_id,
      job.video_project_id,
      job.id,
      outputPath,
    );
    await withTenantContext({ userId: job.requested_by_user_id, organizationId: job.organization_id }, async (tx) => {
      await tx.videoGenerationJob.update({
        where: { id: job.id },
        data: { providerId: provider.id, providerJobId },
      });
    });
    await settleVideoUsageForJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, "SETTLED", `AI generation via ${provider.id}`);
    return { status: "SUCCEEDED" as const, exportAssetId: exportAsset.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI generation failed.";
    const retry = job.attempt_count < job.max_attempts && !/APPROVED is not true/i.test(message);
    await markGenerationJob(job, {
      status: retry ? "RETRY_WAIT" : "FAILED",
      errorMessage: message,
      finished: !retry,
      nextAttemptAt: retry ? new Date(Date.now() + 15_000) : null,
    });
    if (!retry) {
      await settleVideoUsageForJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, "REFUNDED", message).catch(() => undefined);
    }
    return { status: retry ? "RETRY_WAIT" as const : "FAILED" as const, errorMessage: message };
  }
}

async function resolveSourceUris(job: ClaimedGenerationJob, providerId: string) {
  if (!job.source_asset_ids.length) return [] as string[];
  return withTenantContext({ userId: job.requested_by_user_id, organizationId: job.organization_id }, async (tx) => {
    const assets = await tx.videoAsset.findMany({
      where: { id: { in: job.source_asset_ids }, organizationId: job.organization_id, workspaceId: job.workspace_id },
      select: { id: true, storageKey: true },
    });
    // Owned Wan worker stages local workspace files via authenticated upload.
    if (providerId === "owned-wan-worker" || providerId === "pruna-p-video" || providerId === "fal-kling-v3-4k") {
      return assets.map((asset) => resolveVideoAssetFilePath(asset.storageKey));
    }
    // Other adapters may upgrade ids to signed HTTPS URLs in a later milestone.
    return assets.map((asset) => asset.id);
  });
}

async function markGenerationJob(
  job: ClaimedGenerationJob,
  data: { status?: string; progress?: number; errorMessage?: string | null; finished?: boolean; providerJobId?: string; nextAttemptAt?: Date | null },
) {
  await withTenantContext({ userId: job.requested_by_user_id, organizationId: job.organization_id }, async (tx) => {
    await tx.videoGenerationJob.update({
      where: { id: job.id },
      data: {
        ...(data.status ? { status: data.status } : {}),
        ...(data.progress !== undefined ? { progress: data.progress } : {}),
        ...(data.errorMessage !== undefined ? { errorMessage: data.errorMessage } : {}),
        ...(data.providerJobId ? { providerJobId: data.providerJobId } : {}),
        ...(data.nextAttemptAt !== undefined ? { nextAttemptAt: data.nextAttemptAt } : {}),
        ...(data.finished ? { finishedAt: new Date(), workerLeaseExpiresAt: null } : { workerLeaseExpiresAt: new Date(Date.now() + 90_000) }),
      },
    });
  });
}
