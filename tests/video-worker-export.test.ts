import assert from "node:assert/strict";
import { createServer } from "node:net";
import { spawnSync, execFile as execFileCallback } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { test } from "node:test";
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { clearLocalRendererStatusCache, getLocalRendererBinaries, resolveLocalRendererStatus } from "../features/ai-video/local-renderer";

const execFile = promisify(execFileCallback);

async function getAvailablePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolveListen());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not find a free PostgreSQL test port.");
  await new Promise<void>((resolveClose, reject) => server.close((error) => (error ? reject(error) : resolveClose())));
  return address.port;
}

test("queued video worker renders a workspace project into a private export asset", { timeout: 240_000 }, async (context) => {
  clearLocalRendererStatusCache();
  const renderer = await resolveLocalRendererStatus(process.env, true);
  if (!renderer.configured) {
    context.skip("FFmpeg/ffprobe are not installed; the queued workspace export journey stays deferred.");
    return;
  }

  const testDirectory = await mkdtemp(join(tmpdir(), "uas-video-worker-export-"));
  const port = await getAvailablePort();
  const embedded = new EmbeddedPostgres({
    databaseDir: join(testDirectory, "data"),
    user: "postgres",
    password: "temporary-test-password",
    port,
    persistent: false,
    autoRehydrateSymlinks: true,
    onLog: (message) => console.info(`[video-worker-export] ${message}`),
  });
  let admin: Client | undefined;
  let appDb: typeof import("../lib/db") | undefined;
  let closeVideoWorkerPool: (() => Promise<void>) | undefined;
  const mediaDirectory = join(testDirectory, "media");
  const previous = {
    DATABASE_URL: process.env.DATABASE_URL,
    DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
    LOCAL_MEDIA_ROOT: process.env.LOCAL_MEDIA_ROOT,
    VIDEO_WORKER_DATABASE_URL: process.env.VIDEO_WORKER_DATABASE_URL,
    VIDEO_RENDER_WORKER_ENABLED: process.env.VIDEO_RENDER_WORKER_ENABLED,
  };

  try {
    await embedded.initialise();
    await embedded.start();
    admin = new Client({
      host: "127.0.0.1",
      port,
      user: "postgres",
      password: "temporary-test-password",
      database: "postgres",
      connectionTimeoutMillis: 5000,
    });
    await admin.connect();
    await admin.query("CREATE ROLE uas_test_runtime LOGIN PASSWORD 'test-runtime-password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS");
    await admin.query("CREATE ROLE uas_video_worker LOGIN PASSWORD 'video-worker-test-password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS");

    const adminUrl = `postgresql://postgres:temporary-test-password@127.0.0.1:${port}/postgres?schema=public`;
    const appUrl = `postgresql://uas_test_runtime:test-runtime-password@127.0.0.1:${port}/postgres?schema=public`;
    const workerUrl = `postgresql://uas_video_worker:video-worker-test-password@127.0.0.1:${port}/postgres?schema=public`;
    const prismaCli = resolve("node_modules/prisma/build/index.js");
    const migration = spawnSync(process.execPath, [prismaCli, "migrate", "deploy"], {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 60_000,
      env: { ...process.env, MIGRATION_DATABASE_URL: adminUrl, DATABASE_URL: appUrl },
    });
    assert.equal(migration.status, 0, `${migration.stdout}\n${migration.stderr}`);

    await admin.query("GRANT CONNECT ON DATABASE postgres TO uas_test_runtime");
    await admin.query("GRANT USAGE ON SCHEMA public TO uas_test_runtime");
    await admin.query("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO uas_test_runtime");
    await admin.query("REVOKE ALL ON TABLE _prisma_migrations FROM uas_test_runtime");
    await admin.query("GRANT USAGE ON SCHEMA public TO uas_video_worker");
    await admin.query("GRANT SELECT (organization_id, user_id) ON memberships TO uas_video_worker");
    await admin.query("GRANT SELECT (organization_id, id) ON workspaces TO uas_video_worker");
    await admin.query("GRANT SELECT (organization_id, workspace_id, id) ON video_projects TO uas_video_worker");
    await admin.query(
      "GRANT SELECT (id, organization_id, workspace_id, video_project_id, requested_by_user_id, status, progress, attempt_count, max_attempts, cancel_requested_at, next_attempt_at, worker_lease_expires_at, created_at, reel_id) ON video_render_jobs TO uas_video_worker",
    );
    await admin.query(
      "GRANT UPDATE (status, progress, attempt_count, error_message, started_at, finished_at, next_attempt_at, worker_lease_expires_at, updated_at) ON video_render_jobs TO uas_video_worker",
    );

    await admin.query(
      `INSERT INTO auth_users (id, name, email, email_verified, created_at, updated_at)
       VALUES ('export-user-a', 'Export Owner', 'export-owner@example.test', true, now(), now())`,
    );

    process.env.DATABASE_URL = appUrl;
    process.env.DATABASE_POOL_MAX = "1";
    process.env.LOCAL_MEDIA_ROOT = mediaDirectory;
    process.env.VIDEO_WORKER_DATABASE_URL = workerUrl;
    process.env.VIDEO_RENDER_WORKER_ENABLED = "true";

    appDb = await import("../lib/db");
    const { createOrganizationForUser } = await import("../features/accounts/service");
    const { saveVideoProject, createVideoRenderJob, updateVideoRenderJobState, listVideoRenderJobs } = await import("../features/video-studio/service");
    const { saveVideoAsset, listVideoAssets, getVideoAssetContent, getVideoAssetMetadata } = await import("../features/video-studio/media-assets");
    const videoWorkerQueue = await import("../lib/video-worker-queue");
    closeVideoWorkerPool = videoWorkerQueue.closeVideoWorkerPool;
    const { claimNextVideoRenderJob, withWorkerClient } = videoWorkerQueue;
    const { processVideoRenderJob } = await import("../features/video-studio/process-video-render-job");
    const { withTenantContext } = await import("../lib/tenant-context");

    const organization = await createOrganizationForUser("export-user-a", {
      name: "Export Org",
      workspaceName: "Export Workspace",
      selectionType: "GENERAL_BUSINESS",
    });
    const organizationId = organization.organization.id;
    const workspaceId = organization.workspaces[0]!.id;

    const binaries = getLocalRendererBinaries();
    const fixtureDirectory = join(testDirectory, "fixtures");
    await mkdir(fixtureDirectory, { recursive: true });
    const sceneImage = join(fixtureDirectory, "scene.png");
    const ppm = Buffer.concat([Buffer.from("P6\n64 64\n255\n"), Buffer.from(Array.from({ length: 64 * 64 }, () => [40, 120, 220]).flat())]);
    const ppmPath = join(fixtureDirectory, "scene.ppm");
    await writeFile(ppmPath, ppm);
    await execFile(binaries.ffmpeg, ["-hide_banner", "-y", "-i", ppmPath, sceneImage], { timeout: 15000, windowsHide: true });
    const voicePath = join(fixtureDirectory, "voice.wav");
    await execFile(
      binaries.ffmpeg,
      ["-hide_banner", "-f", "lavfi", "-i", "sine=frequency=440:duration=2", "-c:a", "pcm_s16le", "-y", voicePath],
      { timeout: 15000, windowsHide: true },
    );

    const sceneAsset = await saveVideoAsset("export-user-a", organizationId, workspaceId, {
      bytes: await readFile(sceneImage),
      originalName: "scene.png",
      description: "Queued export scene",
    });
    const voiceAsset = await saveVideoAsset("export-user-a", organizationId, workspaceId, {
      bytes: await readFile(voicePath),
      originalName: "voice.wav",
      description: "Queued export voice",
    });

    const projectInput = {
      title: "Queued workspace export",
      brief: "Verify the local worker writes a private MP4 into the shared library.",
      durationSeconds: 10,
      purpose: "Acceptance",
      videoType: "Short-form social video",
      visualStyle: "Documentary",
      audience: "Internal QA",
      industry: "General Business",
      location: "Local",
      language: "English",
      aspectRatio: "9:16",
      exportResolution: "HD",
      creationMode: "image-sequence-to-video",
      script: "Scene one.",
      scenes: [
        {
          title: "Opening",
          durationSeconds: 5,
          narration: "First caption.",
          visualDirection: "Blue still",
          presenterMode: "none",
          assetReference: sceneAsset.id,
          transition: "cut",
          voiceoverAssetReference: voiceAsset.id,
        },
        {
          title: "Close",
          durationSeconds: 5,
          narration: "Second caption.",
          visualDirection: "Blue still again",
          presenterMode: "none",
          assetReference: sceneAsset.id,
          transition: "fade",
          voiceoverAssetReference: "",
        },
      ],
      voiceoverSettings: { enabled: true, gender: "female", style: "Warm", language: "English", speed: 1, pitch: 0, pronunciation: [] },
      presenterSettings: { enabled: false, description: "" },
      subtitleSettings: { enabled: true, language: "English", style: "Clean" },
      musicSettings: { choice: "none", volume: 0.2 },
      brandingSettings: { enabled: true, brandName: "Universal Studio", primaryColor: "#0f766e", logoReference: "" },
    };

    const project = await saveVideoProject("export-user-a", organizationId, workspaceId, projectInput);
    assert.ok(project, "saveVideoProject must return the persisted workspace project");
    const projectId = project.id;

    const queued = await createVideoRenderJob("export-user-a", organizationId, workspaceId, projectId, "workspace-export-0001");
    assert.equal(queued.status, "QUEUED", "with FFmpeg and VIDEO_RENDER_WORKER_ENABLED the request must enter the durable queue");
    assert.equal(queued.providerId, "local-ffmpeg");

    const cancelledQueued = await createVideoRenderJob("export-user-a", organizationId, workspaceId, projectId, "workspace-export-cancel");
    assert.equal(cancelledQueued.status, "QUEUED");
    const cancelled = await updateVideoRenderJobState("export-user-a", organizationId, workspaceId, cancelledQueued.id, "cancel");
    assert.equal(cancelled.status, "CANCELLED");

    const claimed = await withWorkerClient(claimNextVideoRenderJob);
    assert.ok(claimed, "the least-privilege worker role claims the queued job");
    assert.equal(claimed.id, queued.id);
    assert.equal(claimed.attempt_count, 1);

    const result = await processVideoRenderJob(claimed);
    assert.equal(result.status, "SUCCEEDED", "the worker must finish from saved workspace sources");
    assert.ok(result.status === "SUCCEEDED" && result.exportAssetId);

    const jobs = await listVideoRenderJobs("export-user-a", organizationId, workspaceId, projectId);
    const succeeded = jobs.find((job) => job.id === queued.id);
    assert.equal(succeeded?.status, "SUCCEEDED");
    assert.equal(succeeded?.progress, 100);
    assert.equal(succeeded?.outputAssetId, result.status === "SUCCEEDED" ? result.exportAssetId : null);

    const assets = await listVideoAssets("export-user-a", organizationId, workspaceId, projectId);
    const exportAsset = assets.find((asset) => asset.category === "EXPORT");
    assert.ok(exportAsset, "the private shared library must contain the worker export");
    assert.equal(exportAsset.id, result.status === "SUCCEEDED" ? result.exportAssetId : "");
    assert.equal(exportAsset.mimeType, "video/mp4");
    assert.ok(Number(exportAsset.sizeBytes) > 1024);
    const content = await getVideoAssetContent("export-user-a", organizationId, workspaceId, exportAsset.id);
    assert.ok(content.bytes.length > 1024);
    const exportMeta = await getVideoAssetMetadata("export-user-a", organizationId, workspaceId, exportAsset.id);
    assert.equal(existsSync(exportMeta.storagePath), true);

    const probe = await execFile(
      binaries.ffprobe,
      ["-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height", "-of", "json", exportMeta.storagePath],
      { timeout: 15000, windowsHide: true },
    );
    const probed = JSON.parse(probe.stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number }>;
    };
    const videoStream = probed.streams?.find((stream) => stream.codec_type === "video");
    assert.equal(videoStream?.codec_name, "h264");
    assert.equal(videoStream?.width, 720);
    assert.equal(videoStream?.height, 1280);
    assert.ok(Math.abs(Number(probed.format?.duration) - 10) < 0.35);

    const missingAssetJob = await createVideoRenderJob("export-user-a", organizationId, workspaceId, projectId, "workspace-export-fail");
    assert.equal(missingAssetJob.status, "QUEUED");
    await withTenantContext({ userId: "export-user-a", organizationId }, (tx) =>
      tx.videoProject.update({
        where: { id: projectId },
        data: {
          scenes: [
            {
              title: "Broken",
              durationSeconds: 10,
              narration: "",
              visualDirection: "",
              presenterMode: "none",
              assetReference: "00000000-0000-4000-8000-000000000099",
              transition: "cut",
              voiceoverAssetReference: "",
              sourceAudioEnabled: false,
              sourceAudioVolume: 0.75,
              sourceStartSeconds: 0,
            },
          ],
        },
      }),
    );
    const failedClaim = await withWorkerClient(claimNextVideoRenderJob);
    assert.equal(failedClaim?.id, missingAssetJob.id);
    const failed = await processVideoRenderJob(failedClaim!);
    assert.equal(failed.status, "FAILED");
    const failedJob = (await listVideoRenderJobs("export-user-a", organizationId, workspaceId, projectId)).find((job) => job.id === missingAssetJob.id);
    assert.equal(failedJob?.status, "FAILED");
    assert.match(failedJob?.errorMessage ?? "", /missing a valid uploaded image or video clip/i);

    await saveVideoProject("export-user-a", organizationId, workspaceId, projectInput, projectId);
    const retried = await updateVideoRenderJobState("export-user-a", organizationId, workspaceId, missingAssetJob.id, "retry");
    assert.equal(retried.status, "QUEUED", "retry re-enters the queue when the local worker remains configured");
    const retryClaim = await withWorkerClient(claimNextVideoRenderJob);
    assert.equal(retryClaim?.id, missingAssetJob.id);
    const retryResult = await processVideoRenderJob(retryClaim!);
    assert.equal(retryResult.status, "SUCCEEDED");
    assert.equal((await listVideoAssets("export-user-a", organizationId, workspaceId, projectId)).filter((asset) => asset.category === "EXPORT").length, 2);

    const earlyCancelJob = await createVideoRenderJob("export-user-a", organizationId, workspaceId, projectId, "workspace-export-running-cancel");
    const earlyClaim = await withWorkerClient(claimNextVideoRenderJob);
    assert.equal(earlyClaim?.id, earlyCancelJob.id);
    const cancelRequested = await updateVideoRenderJobState("export-user-a", organizationId, workspaceId, earlyCancelJob.id, "cancel");
    assert.ok(cancelRequested.cancelRequestedAt, "a RUNNING cancel request must set cancelRequestedAt without finishing early");
    assert.equal(cancelRequested.status, "RUNNING");
    const cancelledRunning = await processVideoRenderJob(earlyClaim!);
    assert.equal(cancelledRunning.status, "CANCELLED");
    const cancelledRunningJob = (await listVideoRenderJobs("export-user-a", organizationId, workspaceId, projectId)).find(
      (job) => job.id === earlyCancelJob.id,
    );
    assert.equal(cancelledRunningJob?.status, "CANCELLED");
  } finally {
    if (closeVideoWorkerPool) await closeVideoWorkerPool().catch(() => undefined);
    if (appDb) await appDb.closeDatabase().catch(() => undefined);
    if (admin) await admin.end().catch(() => undefined);
    await embedded.stop().catch(() => undefined);
    await rm(testDirectory, { recursive: true, force: true }).catch(() => undefined);
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    clearLocalRendererStatusCache();
  }
});
