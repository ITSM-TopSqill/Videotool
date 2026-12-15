import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { withTenantContext } from "@/lib/tenant-context";
import { withWorkerClient, type ClaimedVideoJob } from "@/lib/video-worker-queue";
import { persistVideoExport, verifyStoredVideoAsset } from "@/features/video-studio/media-assets";
import { renderVideoProjectWithFfmpeg } from "@/features/video-studio/ffmpeg-renderer";
import { validateVideoProject } from "@/features/video-studio/service";
import { projectSnapshotForReel } from "@/features/video-studio/reel-packaging";

export type ProcessVideoRenderJobOptions = {
  signal?: AbortSignal;
  shuttingDown?: () => boolean;
  onActiveController?: (controller: AbortController | undefined) => void;
};

function isUuid(id: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

/** Keep worker/queue error text portable for databases that are not UTF-8 (for example WIN1252 test clusters). */
function asciiSafeMessage(message: string) {
  return message.replace(/[^\t\n\r\x20-\x7E]/g, "?").slice(0, 4000);
}

export async function updateVideoRenderQueueJob(
  job: ClaimedVideoJob,
  data: {
    progress?: number;
    status?: string;
    errorMessage?: string | null;
    nextAttemptAt?: Date | null;
    finished?: boolean;
  },
) {
  const setters: string[] = ["updated_at=now()"];
  const values: unknown[] = [];
  if (data.progress !== undefined) {
    values.push(data.progress);
    setters.push(`progress=$${values.length}`);
  }
  if (data.status !== undefined) {
    values.push(data.status);
    setters.push(`status=$${values.length}`);
  }
  if (data.errorMessage !== undefined) {
    values.push(data.errorMessage);
    setters.push(`error_message=$${values.length}`);
  }
  if (data.nextAttemptAt !== undefined) {
    values.push(data.nextAttemptAt);
    setters.push(`next_attempt_at=$${values.length}`);
  }
  if (data.finished) setters.push("finished_at=now()");
  if (data.finished || data.status !== "RUNNING") setters.push("worker_lease_expires_at=NULL");
  if (data.status === "RUNNING") setters.push("worker_lease_expires_at=now() + interval '90 seconds'");
  values.push(job.id, job.organization_id, job.workspace_id);
  const whereId = values.length - 2;
  const result = await withWorkerClient((client) =>
    client.query(
      `UPDATE video_render_jobs SET ${setters.join(", ")} WHERE id=$${whereId} AND organization_id=$${whereId + 1} AND workspace_id=$${whereId + 2} AND status='RUNNING'`,
      values,
    ),
  );
  if (!result.rowCount) throw new Error("Render job lease was lost before its state update.");
}

export async function loadVideoRenderInputs(job: ClaimedVideoJob) {
  const result = await withTenantContext({ userId: job.requested_by_user_id, organizationId: job.organization_id }, async (tx) => {
    const project = await tx.videoProject.findFirst({
      where: { id: job.video_project_id, organizationId: job.organization_id, workspaceId: job.workspace_id },
    });
    if (!project) throw new Error("Video project was deleted or is no longer available to this worker.");
    const base = validateVideoProject(project);
    let validated = base;
    if (job.reel_id) {
      const reel = base.reelCollection.reels.find((item) => item.id === job.reel_id);
      if (!reel) throw new Error("The queued reel no longer exists on this video project.");
      validated = projectSnapshotForReel(base, reel);
    }
    const sceneIds = validated.scenes.map((scene) => scene.assetReference);
    const voiceoverIds = validated.scenes.map((scene) => scene.voiceoverAssetReference);
    const musicId = validated.musicSettings.choice.startsWith("asset:") ? validated.musicSettings.choice.slice(6) : "";
    const logoId = isUuid(validated.brandingSettings.logoReference) ? validated.brandingSettings.logoReference : "";
    const reelSourceId = base.reelCollection.sourceAssetId;
    const ids = [...new Set([...sceneIds, ...voiceoverIds, musicId, logoId, job.reel_id ? reelSourceId : ""].filter(isUuid))];
    const assets = ids.length
      ? await tx.videoAsset.findMany({
          where: {
            id: { in: ids },
            organizationId: job.organization_id,
            workspaceId: job.workspace_id,
            OR: [{ videoProjectId: null }, { videoProjectId: job.video_project_id }],
          },
          select: { id: true, storageKey: true, mimeType: true, sizeBytes: true, checksumSha256: true },
        })
      : [];
    const byId = new Map(assets.map((asset) => [asset.id, asset]));
    const sceneAssetMetadata = validated.scenes.map((scene) => {
      const asset = byId.get(scene.assetReference);
      if (!asset || (!asset.mimeType.startsWith("image/") && !asset.mimeType.startsWith("video/"))) {
        throw new Error(`Scene "${scene.title}" is missing a valid uploaded image or video clip.`);
      }
      return asset;
    });
    const voiceoverAssetMetadata = validated.scenes.map((scene) => {
      if (!scene.voiceoverAssetReference) return null;
      const asset = byId.get(scene.voiceoverAssetReference);
      if (!asset || !asset.mimeType.startsWith("audio/")) {
        throw new Error(`Scene "${scene.title}" has a missing or invalid recorded voiceover file.`);
      }
      return asset;
    });
    let musicMetadata: (typeof assets)[number] | undefined;
    if (musicId) {
      const music = byId.get(musicId);
      if (!music || !music.mimeType.startsWith("audio/")) {
        throw new Error("The selected workspace music file is unavailable or is not audio.");
      }
      musicMetadata = music;
    }
    let logoMetadata: (typeof assets)[number] | undefined;
    if (logoId) {
      const logo = byId.get(logoId);
      if (!logo || !logo.mimeType.startsWith("image/")) {
        throw new Error("The selected workspace brand logo is unavailable or is not an image.");
      }
      logoMetadata = logo;
    }
    return { project: validated, sceneAssetMetadata, voiceoverAssetMetadata, musicMetadata, logoMetadata };
  });

  const verifiedPaths = new Map<string, string>();
  const allAssets = [
    ...result.sceneAssetMetadata,
    ...result.voiceoverAssetMetadata.filter((asset) => asset !== null),
    ...(result.musicMetadata ? [result.musicMetadata] : []),
    ...(result.logoMetadata ? [result.logoMetadata] : []),
  ];
  for (const asset of [...new Map(allAssets.map((asset) => [asset.id, asset])).values()]) {
    verifiedPaths.set(asset.id, await verifyStoredVideoAsset(asset.storageKey, asset.checksumSha256, Number(asset.sizeBytes)));
  }
  const musicId = result.project.musicSettings.choice.startsWith("asset:") ? result.project.musicSettings.choice.slice(6) : "";
  const logoId = isUuid(result.project.brandingSettings.logoReference) ? result.project.brandingSettings.logoReference : "";
  return {
    project: result.project,
    sources: {
      sceneAssetPaths: result.project.scenes.map((scene) => verifiedPaths.get(scene.assetReference)!),
      sceneVoiceoverPaths: result.project.scenes.map((scene) =>
        scene.voiceoverAssetReference ? verifiedPaths.get(scene.voiceoverAssetReference)! : null,
      ),
      ...(musicId ? { musicPath: verifiedPaths.get(musicId)! } : {}),
      ...(logoId ? { logoPath: verifiedPaths.get(logoId)! } : {}),
    },
  };
}

export async function isVideoRenderCancelRequested(job: ClaimedVideoJob) {
  const result = await withWorkerClient((client) =>
    client.query<{ cancel_requested_at: Date | null }>(
      "SELECT cancel_requested_at FROM video_render_jobs WHERE id=$1 AND organization_id=$2 AND workspace_id=$3 AND status='RUNNING'",
      [job.id, job.organization_id, job.workspace_id],
    ),
  );
  return !result.rows.length || result.rows[0]!.cancel_requested_at !== null;
}

/** Claims must already be RUNNING. Assembles supplied media, persists the export asset, and updates job state. */
export async function processVideoRenderJob(job: ClaimedVideoJob, options: ProcessVideoRenderJobOptions = {}) {
  const controller = new AbortController();
  options.onActiveController?.(controller);
  const externalAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", externalAbort, { once: true });
  }
  const outputDirectory = await mkdtemp(path.join(os.tmpdir(), `uas-video-${job.id}-`));
  let lastProgress = 0;
  let progressWrite = Promise.resolve();
  const cancelPoll = setInterval(() => {
    void isVideoRenderCancelRequested(job)
      .then((cancel) => {
        if (cancel) controller.abort();
      })
      .catch(() => undefined);
  }, 2000);
  cancelPoll.unref();
  const heartbeat = setInterval(() => {
    progressWrite = progressWrite.then(() => updateVideoRenderQueueJob(job, { status: "RUNNING" })).catch(() => undefined);
  }, 20_000);
  heartbeat.unref();
  try {
    if (await isVideoRenderCancelRequested(job)) throw new Error("The render was cancelled by a workspace member.");
    const { project, sources } = await loadVideoRenderInputs(job);
    if (await isVideoRenderCancelRequested(job)) throw new Error("The render was cancelled by a workspace member.");
    const outputPath = path.join(outputDirectory, "render.mp4");
    const result = await renderVideoProjectWithFfmpeg({
      project,
      sources,
      outputPath,
      signal: controller.signal,
      onProgress: (percent) => {
        if (percent - lastProgress < 3 && percent < 100) return;
        lastProgress = percent;
        progressWrite = progressWrite
          .then(() => updateVideoRenderQueueJob(job, { progress: Math.min(99, percent), status: "RUNNING" }))
          .catch(() => undefined);
      },
    });
    await progressWrite;
    if (await isVideoRenderCancelRequested(job)) throw new Error("The render was cancelled by a workspace member.");
    const exportAsset = await persistVideoExport(
      job.requested_by_user_id,
      job.organization_id,
      job.workspace_id,
      job.video_project_id,
      job.id,
      result.outputPath,
    );
    try {
      const { settleVideoUsageForJob } = await import("./usage");
      await settleVideoUsageForJob(
        job.requested_by_user_id,
        job.organization_id,
        job.workspace_id,
        job.id,
        "SETTLED",
        "Conventional FFmpeg export succeeded.",
      );
    } catch (usageError) {
      console.warn(`[video-worker] job ${job.id} usage settle skipped:`, usageError);
    }
    console.info(`[video-worker] job ${job.id} succeeded; export ${exportAsset.id}, ${result.fileSizeBytes} bytes`);
    return { status: "SUCCEEDED" as const, exportAssetId: exportAsset.id, fileSizeBytes: result.fileSizeBytes };
  } catch (error) {
    const message = asciiSafeMessage(error instanceof Error ? error.message : "Unknown render error.");
    const errorCode = error && typeof error === "object" && "code" in error ? String(error.code) : "";
    const shuttingDown = Boolean(options.shuttingDown?.());
    const cancelled = !shuttingDown && (controller.signal.aborted || message.includes("cancelled"));
    const retryable = ["ECONNRESET", "ETIMEDOUT", "ECONNREFUSED", "EPIPE", "08000", "08003", "08006"].includes(errorCode);
    const retry = !cancelled && job.attempt_count < job.max_attempts && (shuttingDown || retryable);
    await updateVideoRenderQueueJob(
      job,
      retry
        ? {
            status: "RETRY_WAIT",
            progress: 0,
            errorMessage: shuttingDown
              ? "Worker is shutting down; job will restart from the saved source files."
              : `A temporary worker/database error occurred (${errorCode}); the job will retry from saved sources.`,
            nextAttemptAt: new Date(Date.now() + (job.attempt_count === 1 ? 10_000 : 30_000)),
          }
        : { status: cancelled ? "CANCELLED" : "FAILED", errorMessage: message, finished: true },
    ).catch((stateError: unknown) => console.error(`[video-worker] job ${job.id} state recovery failed:`, stateError));
    if (!retry) {
      try {
        const { settleVideoUsageForJob } = await import("./usage");
        await settleVideoUsageForJob(
          job.requested_by_user_id,
          job.organization_id,
          job.workspace_id,
          job.id,
          cancelled ? "CANCELLED" : "REFUNDED",
          cancelled ? "Render cancelled." : "Render failed; reserved units refunded.",
        );
      } catch (usageError) {
        console.warn(`[video-worker] job ${job.id} usage refund skipped:`, usageError);
      }
    }
    console.error(`[video-worker] job ${job.id} ${cancelled ? "cancelled" : "failed"}: ${message}`);
    return {
      status: (retry ? "RETRY_WAIT" : cancelled ? "CANCELLED" : "FAILED") as "RETRY_WAIT" | "CANCELLED" | "FAILED",
      errorMessage: message,
    };
  } finally {
    clearInterval(cancelPoll);
    clearInterval(heartbeat);
    options.onActiveController?.(undefined);
    if (options.signal) options.signal.removeEventListener("abort", externalAbort);
    await progressWrite;
    await rm(outputDirectory, { recursive: true, force: true });
  }
}
