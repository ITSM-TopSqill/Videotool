import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import EmbeddedPostgres from "embedded-postgres";
import { Client } from "pg";
import { claimNextImageGenerationJob, closeImageWorkerPool, withImageWorkerClient } from "../lib/image-generation-queue";
import { generateDesignExport } from "../features/design-studio/exports";

async function getAvailablePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolveListen());
  });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Could not find a free PostgreSQL test port.");
  await new Promise<void>((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return address.port;
}

test("PostgreSQL row-level security isolates organizations and resets pooled tenant context", { timeout: 180_000 }, async () => {
  const testDirectory = await mkdtemp(join(tmpdir(), "universal-ai-studio-postgres-"));
  const port = await getAvailablePort();
  const embedded = new EmbeddedPostgres({
    databaseDir: join(testDirectory, "data"),
    user: "postgres",
    password: "temporary-test-password",
    port,
    persistent: false,
    autoRehydrateSymlinks: true,
    onLog: (message) => console.info(`[postgres-test] ${message}`),
  });
  let admin: Client | undefined;
  let appPool: Client | undefined;
  let videoWorker: Client | undefined;
  let appDb: typeof import("../lib/db") | undefined;
  const mediaDirectory = join(testDirectory, "media");
  const previousMediaRoot = process.env.LOCAL_MEDIA_ROOT;
  const previousImageWorkerDatabaseUrl = process.env.IMAGE_GENERATION_WORKER_DATABASE_URL;

  try {
    console.info("[postgres-test] Initializing temporary PostgreSQL cluster…");
    await embedded.initialise();
    console.info("[postgres-test] Starting PostgreSQL…");
    await embedded.start();
    console.info("[postgres-test] Connecting to temporary PostgreSQL database…");

    admin = new Client({ host: "127.0.0.1", port, user: "postgres", password: "temporary-test-password", database: "postgres", connectionTimeoutMillis: 5000 });
    await admin.connect();
    console.info("[postgres-test] Creating non-bypass runtime role…");
    await admin.query("CREATE ROLE uas_test_runtime LOGIN PASSWORD 'test-runtime-password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS");
    await admin.query("CREATE ROLE uas_video_worker LOGIN PASSWORD 'video-worker-test-password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS");
    await admin.query("CREATE ROLE uas_image_worker LOGIN PASSWORD 'image-worker-test-password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS");
    console.info("[postgres-test] Preparing migration command…");

    const adminUrl = `postgresql://postgres:temporary-test-password@127.0.0.1:${port}/postgres?schema=public`;
    const appUrl = `postgresql://uas_test_runtime:test-runtime-password@127.0.0.1:${port}/postgres?schema=public`;
    const prismaCli = resolve("node_modules/prisma/build/index.js");
    console.info("[postgres-test] Applying Prisma migration…");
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
    // Column grants must match prisma/video-worker-role-setup.sql (includes reel_id for claim RETURNING).
    await admin.query("GRANT SELECT (id, organization_id, workspace_id, video_project_id, requested_by_user_id, status, progress, attempt_count, max_attempts, cancel_requested_at, next_attempt_at, worker_lease_expires_at, created_at, reel_id) ON video_render_jobs TO uas_video_worker");
    await admin.query("GRANT UPDATE (status, progress, attempt_count, error_message, started_at, finished_at, next_attempt_at, worker_lease_expires_at, updated_at) ON video_render_jobs TO uas_video_worker");
    await admin.query("GRANT CONNECT ON DATABASE postgres TO uas_image_worker");
    await admin.query("GRANT USAGE ON SCHEMA public TO uas_image_worker");
    await admin.query("GRANT SELECT (organization_id, user_id) ON memberships TO uas_image_worker");
    await admin.query("GRANT SELECT (organization_id, id) ON workspaces TO uas_image_worker");
    await admin.query("GRANT SELECT (organization_id, workspace_id, id) ON creative_designs TO uas_image_worker");
    await admin.query("GRANT SELECT (id, organization_id, workspace_id, creative_design_id, requested_by_user_id, status, variation_count, completed_count, attempt_count, max_attempts, next_attempt_at, worker_lease_expires_at, created_at) ON image_generation_jobs TO uas_image_worker");
    await admin.query("GRANT UPDATE (status, progress, attempt_count, error_summary, started_at, finished_at, next_attempt_at, worker_lease_token, worker_lease_expires_at, updated_at) ON image_generation_jobs TO uas_image_worker");
    process.env.IMAGE_GENERATION_WORKER_DATABASE_URL = `postgresql://uas_image_worker:image-worker-test-password@127.0.0.1:${port}/postgres?schema=public`;

    await admin.query(
      `INSERT INTO auth_users (id, name, email, email_verified, created_at, updated_at)
       VALUES ('test-user-a', 'Owner A', 'owner-a@example.test', true, now(), now()),
              ('test-user-b', 'Owner B', 'owner-b@example.test', true, now(), now()),
              ('test-member-a', 'Member A', 'member-a@example.test', true, now(), now())`
    );
    process.env.DATABASE_URL = appUrl;
    process.env.DATABASE_POOL_MAX = "1";

    const databaseModule = await import("../lib/db");
    appDb = databaseModule;
    const { createOrganizationForUser, createWorkspaceForUser, listOrganizationsForUser, updateWorkspaceIndustry } =
      await import("../features/accounts/service");
    const { createProjectForWorkspace, deleteProjectForWorkspace, importLegacyProjectsForWorkspace, listProjectsForWorkspace } =
      await import("../features/projects/service");
    const { createWorkspaceBrand, deleteWorkspaceBrand, listWorkspaceBrands, updateWorkspaceBrand } =
      await import("../features/brands/service");
    const { createContentDraft, deleteContentDraft, listContentDrafts, updateContentDraft } =
      await import("../features/content-drafts/service");
    const { generateContentDraftForWorkspace } = await import("../features/content-drafts/generation-service");
    const { createDesignDocument, deleteDesignDocument, duplicateDesignDocument, importDocxAsBrochure, listDesignDocuments, updateDesignDocument } =
      await import("../features/design-studio/service");
    const { addCreativeOutputAsset, claimCreativeImageGenerationJob, createCreativeBrandStyle, createCreativeDesign, createCreativeImageGenerationJob, createCreativeLayoutVariations, deleteCreativeBrandStyle, deleteCreativeDesign, duplicateCreativeDesign, getCreativeImageGenerationJob, listCreativeBrandStyles, listCreativeDesigns, renewCreativeImageGenerationLease, retryCreativeImageGenerationJob, updateCreativeDesign, updateCreativeImageGenerationJob } =
      await import("../features/creative-studio/service");
    const { createWorkspaceTemplate, deleteWorkspaceTemplate, listWorkspaceTemplates } = await import("../features/templates/service");
    const { createVideoRenderJob, deleteVideoProject, listVideoProjectVersions, listVideoProjects, restoreVideoProjectVersion, saveVideoProject, updateVideoRenderJobState } =
      await import("../features/video-studio/service");
    const { addAssetUsage, archiveVideoAsset, deleteVideoAsset, getVideoAssetContent, listAssetUsages, listAssetVersions, listVideoAssets, removeAssetUsage, replaceVideoAssetVersion, restoreVideoAsset, saveVideoAsset } = await import("../features/video-studio/media-assets");
    const { reconcileWorkspaceAssetStorage } = await import("../features/assets/reconciliation");
    const { createStorageOperation, transitionStorageOperation } = await import("../features/assets/storage-operations");

    const organizationA = await createOrganizationForUser("test-user-a", {
      name: "Customer A",
      workspaceName: "A Main",
      selectionType: "GENERAL_BUSINESS",
    });
    const organizationASecond = await createOrganizationForUser("test-user-a", {
      name: "Customer A Second",
      workspaceName: "A Second Main",
      selectionType: "CUSTOM_INDUSTRY",
      customIndustryName: "Renewable Energy",
    });
    const organizationB = await createOrganizationForUser("test-user-b", {
      name: "Customer B",
      workspaceName: "B Main",
      selectionType: "GENERAL_BUSINESS",
    });
    const { withTenantContext } = await import("../lib/tenant-context");

    const projectA = await createProjectForWorkspace("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, {
      name: "Universal launch plan",
      industry: "General Business",
      brand: "North Star",
      audience: "Small business teams",
      language: "English",
      contentTypes: ["Social posts", "Blogs"],
      frequency: "Weekly",
    });
    const projectB = await createProjectForWorkspace("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, {
      name: "Customer B campaign",
      industry: "Education",
      brand: "Learning Co",
      audience: "Students",
      language: "English",
      contentTypes: ["Articles"],
      frequency: "Monthly",
    });
    const legacyProject = {
      id: 1700000000001,
      name: "Imported local campaign",
      industry: "General Business",
      brand: "North Star",
      audience: "Small business teams",
      language: "English",
      contentTypes: ["Social posts"],
      frequency: "Weekly",
    };
    const firstImport = await importLegacyProjectsForWorkspace("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, [
      legacyProject,
      legacyProject,
      { ...legacyProject, id: 1700000000002, name: "" },
      { ...legacyProject, id: "bad-id" },
    ]);
    assert.equal(firstImport.importedCount, 1);
    assert.equal(firstImport.skippedCount, 1, "duplicate IDs in one batch are skipped");
    assert.equal(firstImport.rejected.length, 2, "invalid local records are reported without aborting valid imports");
    const repeatedImport = await importLegacyProjectsForWorkspace("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, [
      { ...legacyProject, name: "Changed in the browser after import" },
    ]);
    assert.equal(repeatedImport.importedCount, 0);
    assert.equal(repeatedImport.skippedCount, 1, "reimporting an existing local ID never creates a duplicate");
    const importedProjects = (await listProjectsForWorkspace("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).projects;
    assert.equal(importedProjects.find((project) => project.legacyId === String(legacyProject.id))?.name, legacyProject.name,
      "reimport does not overwrite workspace edits or the original imported record");
    await assert.rejects(
      importLegacyProjectsForWorkspace("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, [legacyProject]),
      /belong to this organization/
    );
    const brandA = await createWorkspaceBrand("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, {
      name: "North Star Studio",
      description: "A universal small-business brand profile.",
      audience: "Small business teams",
      voice: "Clear and helpful",
    });
    const generatedDraft = await generateContentDraftForWorkspace(
      "test-user-a",
      organizationA.organization.id,
      organizationA.workspaces[0].id,
      {
        brief: "Write a neutral launch post without adding facts.",
        title: "Workspace launch",
        contentType: "Social post",
        language: "English",
        tone: "Clear",
        platform: "LinkedIn",
        projectId: projectA.id,
        brandId: brandA.id,
      },
      {
        id: "test-provider",
        label: "Test provider",
        mode: "development-demo",
        async generate(input) {
          assert.equal(input.project?.name, projectA.name);
          assert.equal(input.brand?.name, brandA.name);
          return { text: "Provider-generated test draft", inputTokens: 10, outputTokens: 5 };
        },
      }
    );
    assert.equal(generatedDraft.draft.projectId, projectA.id);
    assert.equal(generatedDraft.draft.brandId, brandA.id);
    assert.equal(generatedDraft.draft.generationProviderId, "test-provider");
    assert.equal(generatedDraft.draft.generationInputTokens, 10);
    const designA = await createDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, {
      title: "Universal company brochure",
      format: "Brochure",
      theme: "editorial",
      brandId: brandA.id,
      pages: [{ heading: "About our company", body: "Describe the organization using verified facts.", highlight: "Add a supported key message." }],
    });
    assert.equal((await listDesignDocuments("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 1);
    const revisedDesign = await updateDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, designA.id, {
      title: "Updated universal company brochure",
      format: "Brochure",
      theme: "modern",
      brandId: brandA.id,
      pages: [{ heading: "Our organization", body: "Edited copy.", highlight: "Human reviewed." }, { heading: "Next steps", body: "Contact our team.", highlight: "" }],
    });
    assert.equal(revisedDesign?.title, "Updated universal company brochure");
    assert.equal(Array.isArray(revisedDesign?.pages), true);
    assert.equal(revisedDesign?.brandId, brandA.id);
    assert.deepEqual((revisedDesign?.pages as Array<{ heading: string }>).map((page) => page.heading), ["Our organization", "Next steps"], "edited brochure page order is persisted as the document sequence");
    const designCopy = await duplicateDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, designA.id);
    assert.equal(designCopy.title, "Updated universal company brochure copy");
    assert.equal(designCopy.brandId, brandA.id, "duplicates preserve their workspace brand association");
    await assert.rejects(
      updateDesignDocument("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, designA.id, {
        title: "Unauthorized", format: "Brochure", theme: "editorial", pages: [{ heading: "No", body: "", highlight: "" }],
      }),
      /belong to this organization/
    );
    await assert.rejects(
      listDesignDocuments("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id),
      /belong to this organization/
    );
    const videoInput = {
      title: "Universal company introduction", brief: "Create an introductory video using supplied facts.", researchNotes: "Claim: 12 teams use this workflow. Source: https://example.test/report. Human reviewed: 2026-11-19.", durationSeconds: 30,
      purpose: "Brand awareness", videoType: "Short-form social video", visualStyle: "Documentary", audience: "Business teams",
      industry: "General Business", location: "Pune", language: "Indian English", aspectRatio: "9:16", exportResolution: "4K", script: "Opening narration.",
      scenes: [{ title: "Opening", durationSeconds: 10, narration: "Welcome.", visualDirection: "Use an abstract branded background.", presenterMode: "voiceover", assetReference: "", voiceoverAssetReference: "", transition: "cut" }],
      voiceoverSettings: { enabled: true, gender: "female", style: "Warm", language: "Indian English", speed: 1, pitch: 0, pronunciation: [{ term: "UAS", pronunciation: "you ay ess" }] },
      presenterSettings: { enabled: false, description: "" }, subtitleSettings: { enabled: true, language: "English", style: "Clean" },
      musicSettings: { choice: "none", volume: 0.2 }, brandingSettings: { enabled: true, brandName: "North Star", primaryColor: "#4f46e5", logoReference: "" },
    };
    const videoA = await saveVideoProject("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoInput);
    assert.ok(videoA);
    assert.equal(videoA.researchNotes, videoInput.researchNotes, "manual fact/source notes persist in the tenant's PostgreSQL video project");
    const initialVideoVersions = await listVideoProjectVersions("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id);
    assert.equal(initialVideoVersions.length, 1, "creating a video project creates its first immutable snapshot");
    assert.equal(initialVideoVersions[0]?.versionNumber, 1);
    process.env.LOCAL_MEDIA_ROOT = mediaDirectory;
    const pngFixture = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/gZ8AAAAASUVORK5CYII=", "base64");
    const uploadedAsset = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: pngFixture, originalName: "../cover.png", projectId: videoA.id });
    assert.equal(uploadedAsset.originalName, "cover.png", "uploaded names are reduced to safe basenames");
    const wavFixture = Buffer.alloc(44);
    wavFixture.write("RIFF", 0); wavFixture.writeUInt32LE(36, 4); wavFixture.write("WAVE", 8); wavFixture.write("fmt ", 12);
    wavFixture.writeUInt32LE(16, 16); wavFixture.writeUInt16LE(1, 20); wavFixture.writeUInt16LE(1, 22); wavFixture.writeUInt32LE(8000, 24);
    wavFixture.writeUInt32LE(16000, 28); wavFixture.writeUInt16LE(2, 32); wavFixture.writeUInt16LE(16, 34); wavFixture.write("data", 36); wavFixture.writeUInt32LE(0, 40);
    const recordedVoice = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: wavFixture, originalName: "opening-voice.wav" });
    const videoWithSharedMedia = {
      ...videoInput,
      creationMode: "image-sequence-to-video",
      scenes: [{ ...videoInput.scenes[0], assetReference: uploadedAsset.id, voiceoverAssetReference: recordedVoice.id }],
      voiceoverSettings: { ...videoInput.voiceoverSettings, volume: 0.75 },
      musicSettings: { choice: `asset:${recordedVoice.id}`, volume: 0.12 },
      brandingSettings: { ...videoInput.brandingSettings, logoReference: uploadedAsset.id },
    };
    const savedVideoWithMedia = await saveVideoProject("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoWithSharedMedia, videoA.id);
    assert.equal(savedVideoWithMedia?.creationMode, "image-sequence-to-video", "the selected mode persists with the workspace video project");
    assert.equal((savedVideoWithMedia?.scenes as Array<{ voiceoverAssetReference: string }>)[0]?.voiceoverAssetReference, recordedVoice.id, "scene-specific human recordings persist as workspace asset references");
    const editedVideoVersions = await listVideoProjectVersions("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id);
    assert.equal(editedVideoVersions.length, 2, "each successful project save creates one immutable version");
    assert.equal(editedVideoVersions[0]?.versionNumber, 2);
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, recordedVoice.id)).some((usage) => usage.studio === "VIDEO" && usage.recordId === videoA.id), true, "video voiceover and music references prevent accidental source deletion");
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "VIDEO" && usage.recordId === videoA.id), true, "scene media and logo are tracked as durable video usage");
    await assert.rejects(deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, recordedVoice.id), /referenced|in use/i, "a recorded voice file cannot be deleted while the video uses it");
    await assert.rejects(saveVideoProject("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, videoWithSharedMedia), /workspace|current image|audio/i, "video media references cannot cross workspace or organization boundaries");
    await assert.rejects(listVideoProjectVersions("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, videoA.id), /not found|workspace|organization|member/i, "video version history cannot cross organization boundaries");
    await assert.rejects(restoreVideoProjectVersion("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, videoA.id, editedVideoVersions[0]!.id), /not found|workspace|organization|member/i, "video versions cannot be restored across organization boundaries");
    const restoredInitial = await restoreVideoProjectVersion("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id, initialVideoVersions[0]!.id);
    assert.equal(restoredInitial.project?.researchNotes, videoInput.researchNotes, "restoring a version restores its saved research and script state");
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "VIDEO" && usage.recordId === videoA.id), false, "restoring an earlier state updates current asset usages");
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "VIDEO_VERSION"), true, "historical snapshots retain usage references needed for later restore");
    await assert.rejects(deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id), /referenced|in use/i, "an asset referenced by a historical video version cannot be deleted");
    const restoredWithMedia = await restoreVideoProjectVersion("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id, editedVideoVersions[0]!.id);
    assert.equal((restoredWithMedia.project?.scenes as Array<{ voiceoverAssetReference: string }>)[0]?.voiceoverAssetReference, recordedVoice.id, "restoring a media-backed version restores its workspace asset references");
    const concurrentVideoSaves = await Promise.all([
      saveVideoProject("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { ...videoWithSharedMedia, title: "Concurrent edit A" }, videoA.id),
      saveVideoProject("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { ...videoWithSharedMedia, title: "Concurrent edit B" }, videoA.id),
    ]);
    assert.equal(concurrentVideoSaves.every(Boolean), true);
    const concurrentVideoVersions = await listVideoProjectVersions("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id);
    assert.deepEqual(concurrentVideoVersions.map((version) => version.versionNumber).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6], "concurrent edits serialize and retain a contiguous version history");
    const docxBytes = (await generateDesignExport("docx", { title: "Imported customer story", format: "Brochure", theme: "editorial", brandId: null, pages: [{ heading: "A clearer workflow", body: "Teams can review a shared document.\nThey can reuse the saved source content.", highlight: "Keep the verified details.", imageAssetIds: [] }] })).bytes;
    const docxAsset = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: docxBytes, originalName: "customer-story.docx" });
    const importedBrochure = await importDocxAsBrochure("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, docxAsset.id);
    assert.equal(importedBrochure.format, "Brochure");
    assert.equal((importedBrochure.pages as Array<{ body: string }>)[0]?.body.includes("Teams can review a shared document."), true, "imported DOCX paragraphs become editable page text");
    assert.deepEqual(importedBrochure.sourceAssetIds, [docxAsset.id], "the source DOCX remains linked to the saved brochure");
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, docxAsset.id)).some((usage) => usage.studio === "BROCHURE_SOURCE" && usage.recordId === importedBrochure.id), true, "source documents have durable usage references");
    await assert.rejects(importDocxAsBrochure("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, docxAsset.id), /workspace|organization|member/i, "document import cannot cross workspace boundaries");
    await assert.rejects(deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, docxAsset.id), /referenced|in use/i, "a DOCX source cannot be deleted while its brochure refers to it");
    await deleteDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, importedBrochure.id);
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, docxAsset.id)).some((usage) => usage.studio === "BROCHURE_SOURCE" && usage.recordId === importedBrochure.id), false, "deleting the brochure removes its source usage reference transactionally");
    const creativeInput = {
      title: "Universal campaign launch", creativeType: "advertisement", prompt: "Use a calm editorial product composition with room for copy.",
      brief: { creationMode: "product-marketing", industry: "General Business", audience: "Small business teams", language: "English", location: "Pune", tone: "Clear", style: "Editorial", platform: "Instagram" },
      aspectRatio: "4:5", brandId: brandA.id, sourceAssetIds: [uploadedAsset.id],
      designState: { headline: "A better way to work", subtitle: "Built around your team", body: "Thoughtful tools for everyday progress.", cta: "Learn more", backgroundColor: "#172235", textColor: "#FFFFFF", accentColor: "#F2B84B", layout: "editorial", sourceAssetId: uploadedAsset.id, logoAssetId: uploadedAsset.id, imageX: 12, imageY: 8, imageWidth: 72, imageHeight: 68, imageLayer: "background", textX: 9, textY: 52, textWidth: 80, logoX: 4, logoY: 6, logoWidth: 18 },
    };
    const creativeA = await createCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeInput);
    assert.equal((creativeA.designState as { imageWidth: number }).imageWidth, 72, "independent layer sizing persists in workspace storage");
    assert.equal((creativeA.designState as { textY: number }).textY, 52, "independent text position persists in workspace storage");
    assert.equal((await listCreativeDesigns("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 1);
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "CREATIVE" && usage.recordId === creativeA.id), true, "source image gets a durable CREATIVE usage reference");
    const imageJobKey = randomUUID();
    const imageJob = await createCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id, 2, imageJobKey, true);
    const imageJobSecond = await createCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id, 1, randomUUID(), true);
    assert.equal((await createCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id, 2, imageJobKey, true)).id, imageJob.id, "generation enqueue is idempotent for the same key");
    await assert.rejects(createCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id, 3, imageJobKey, true), /different generation request/);
    await assert.rejects(getCreativeImageGenerationJob("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, imageJob.id), /workspace|organization|member/i);
    const hiddenImageJob = await withTenantContext({ userId: "test-user-b", organizationId: organizationB.organization.id }, (tx) => tx.imageGenerationJob.findUnique({ where: { id: imageJob.id } }));
    assert.equal(hiddenImageJob, null, "forced RLS hides generation jobs from another tenant");
    const queueClaims = await Promise.all([
      withImageWorkerClient(claimNextImageGenerationJob),
      withImageWorkerClient(claimNextImageGenerationJob),
    ]);
    const claimedImageJobs = queueClaims.filter((claim): claim is NonNullable<typeof claim> => claim !== null);
    assert.equal(new Set(claimedImageJobs.map((claim) => claim.job.id)).size, 2, "concurrent local workers claim distinct image jobs");
    assert.ok(claimedImageJobs.some((claim) => claim.job.id === imageJobSecond.id), "the second queued image job remains independently claimable");
    const imageJobClaim = claimedImageJobs.find((claim) => claim.job.id === imageJob.id);
    assert.ok(imageJobClaim, "the restricted worker can claim the queued job without reading its prompt or customer content");
    await assert.rejects(withImageWorkerClient((client) => client.query("SELECT prompt FROM image_generation_jobs WHERE id=$1", [imageJob.id])), /permission denied/i, "the queue database role cannot read prompts");
    let imageJobLease = imageJobClaim.leaseToken;
    assert.equal(await claimCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id), null, "a processing job cannot be claimed twice");
    await renewCreativeImageGenerationLease("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id, imageJobLease!);
    const renewedJob = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.imageGenerationJob.findUnique({ where: { id: imageJob.id }, select: { workerLeaseExpiresAt: true } }));
    assert.ok(renewedJob?.workerLeaseExpiresAt && renewedJob.workerLeaseExpiresAt.getTime() > Date.now() + 4 * 60_000, "an active worker can renew its bounded lease");
    await updateCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id, imageJobLease!, { progress: 37 });
    assert.equal((await getCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id)).progress, 37);
    await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.imageGenerationJob.update({ where: { id: imageJob.id }, data: { workerLeaseExpiresAt: new Date(Date.now() - 1000) } }));
    assert.equal((await getCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id)).status, "FAILED", "an expired processing lease becomes safely retryable");
    await assert.rejects(updateCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id, imageJobLease!, { progress: 80 }), /no longer processing/, "a stale worker lease cannot update a recovered job");
    for (let attempt = 2; attempt <= 3; attempt += 1) {
      await retryCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id);
      const retryClaim = await withImageWorkerClient(claimNextImageGenerationJob);
      assert.ok(retryClaim);
      assert.equal(retryClaim.job.id, imageJob.id);
      imageJobLease = retryClaim.leaseToken;
      assert.equal((await getCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id)).attemptCount, attempt);
      await updateCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id, imageJobLease!, { status: "FAILED", errorSummary: "Safe test failure." });
    }
    await assert.rejects(retryCreativeImageGenerationJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageJob.id), /cannot be retried/);
    const creativeVariations = await createCreativeLayoutVariations("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id);
    assert.equal(creativeVariations.length, 3, "a single variation request saves all three layouts");
    assert.deepEqual(creativeVariations.map((variation) => (variation.designState as { textAlignment: string }).textAlignment), ["left", "center", "right"]);
    await assert.rejects(createCreativeLayoutVariations("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, creativeA.id), /workspace|organization|member|not found/i, "variations cannot be created across tenants");
    await assert.rejects(createCreativeDesign("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, creativeInput), /belong to this organization/);
    await assert.rejects(createCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { ...creativeInput, sourceAssetIds: ["00000000-0000-4000-8000-000000000000"], designState: { ...creativeInput.designState, sourceAssetId: "00000000-0000-4000-8000-000000000000", logoAssetId: null } }), /selected images are unavailable/);
    const updatedCreative = await updateCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id, { ...creativeInput, title: "Updated universal campaign" });
    assert.equal(updatedCreative.title, "Updated universal campaign");
    const generatedCreative = await addCreativeOutputAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id, uploadedAsset.id, "local-comfyui");
    assert.equal(generatedCreative.generationProviderId, "local-comfyui", "generated output records the provider that created it");
    const creativeToCreative = await createCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { ...creativeInput, title: "A new direction from a saved creative", brief: { ...creativeInput.brief, creationMode: "creative-to-creative", sourceCreativeId: creativeA.id }, designState: { ...creativeInput.designState, logoAssetId: null } });
    assert.equal((creativeToCreative.brief as { sourceCreativeId: string }).sourceCreativeId, creativeA.id, "a saved same-workspace creative can seed an independently editable design");
    await assert.rejects(createCreativeDesign("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, { ...creativeInput, brief: { ...creativeInput.brief, creationMode: "creative-to-creative", sourceCreativeId: creativeA.id } }), /belong to this organization|workspace|organization|member/i, "a saved creative source cannot cross tenant boundaries");
    const creativeCopy = await duplicateCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id);
    assert.equal(creativeCopy.outputAssetIds.includes(uploadedAsset.id), true, "duplicated editable creatives keep their shared output assets");
    const hiddenCreative = await withTenantContext({ userId: "test-user-b", organizationId: organizationB.organization.id }, (tx) => tx.creativeDesign.findUnique({ where: { id: creativeA.id } }));
    assert.equal(hiddenCreative, null, "forced RLS hides a known creative ID from another tenant");
    const savedStyle = await createCreativeBrandStyle("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { name: "Universal studio style", settings: { backgroundColor: "#172235", textColor: "#FFFFFF", accentColor: "#F2B84B", fontFamily: "Georgia", layout: "editorial", textAlignment: "center", verticalPosition: "center", textScale: 1.1, lineSpacing: 1.1, paddingPercent: 9 } });
    assert.equal((await listCreativeBrandStyles("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 1, "reusable styles are listed within their workspace");
    await assert.rejects(listCreativeBrandStyles("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id), /workspace|organization|member/i);
    const hiddenStyle = await withTenantContext({ userId: "test-user-b", organizationId: organizationB.organization.id }, (tx) => tx.creativeBrandStyle.findUnique({ where: { id: savedStyle.id } }));
    assert.equal(hiddenStyle, null, "forced RLS hides reusable styles from another tenant");
    await deleteCreativeBrandStyle("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, savedStyle.id);
    const savedTemplate = await createWorkspaceTemplate("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { name: "Universal brochure template", kind: "DOCUMENT", content: { title: "Product brochure", format: "Brochure", theme: "modern", brandId: brandA.id, pages: [{ heading: "A clearer product story", body: "Editable text and a shared image.", highlight: "Built for every team.", imageAssetIds: [uploadedAsset.id] }] } });
    assert.equal((await listWorkspaceTemplates("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 1, "workspace templates can be reused by authorized members");
    await assert.rejects(listWorkspaceTemplates("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id), /workspace|organization|member/i);
    const hiddenTemplate = await withTenantContext({ userId: "test-user-b", organizationId: organizationB.organization.id }, (tx) => tx.workspaceTemplate.findUnique({ where: { id: savedTemplate.id } }));
    assert.equal(hiddenTemplate, null, "forced RLS hides workspace templates from other tenants");
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "TEMPLATE" && usage.recordId === savedTemplate.id), true, "template image references are visible to the safe-deletion guard");
    await deleteCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeCopy.id);
    await assert.rejects(deleteCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id), /used as the source/i, "a creative with derived designs cannot be deleted out from under them");
    await deleteCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeToCreative.id);
    for (const variation of creativeVariations) await deleteCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, variation.id);
    await deleteCreativeDesign("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, creativeA.id);
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "CREATIVE"), false, "deleting a creative removes its usage references transactionally");
    await assert.rejects(deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id), /referenced|in use/i, "template image usage prevents permanent deletion");
    await deleteWorkspaceTemplate("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, savedTemplate.id);
    const imageBrochure = await createDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { title: "Image brochure", format: "Brochure", theme: "editorial", brandId: brandA.id, pages: [{ heading: "Product overview", body: "Workspace image selected for reuse.", highlight: "Verified product image", imageAssetIds: [uploadedAsset.id] }] });
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "BROCHURE" && usage.recordId === imageBrochure.id), true, "brochure pages track shared images as workspace usages");
    await assert.rejects(createDesignDocument("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, { title: "Foreign image", format: "Presentation", theme: "modern", brandId: null, pages: [{ heading: "Unauthorized", body: "", highlight: "", imageAssetIds: [uploadedAsset.id] }] }), /page images are unavailable in this workspace/);
    const imagePresentation = await updateDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageBrochure.id, { title: "Image presentation", format: "Presentation", theme: "modern", brandId: brandA.id, pages: [{ heading: "Product overview", body: "Reuse the same image in slides.", highlight: "Verified product image", imageAssetIds: [uploadedAsset.id] }] });
    assert.equal(imagePresentation?.format, "Presentation");
    const presentationUsages = await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id);
    assert.equal(presentationUsages.some((usage) => usage.studio === "PRESENTATION" && usage.recordId === imageBrochure.id), true, "presentation pages track shared images");
    assert.equal(presentationUsages.some((usage) => usage.studio === "BROCHURE" && usage.recordId === imageBrochure.id), false, "changing document format replaces its old studio usage");
    const presentationCopy = await duplicateDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageBrochure.id);
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).some((usage) => usage.studio === "PRESENTATION" && usage.recordId === presentationCopy.id), true, "duplicated presentations retain their image usage");
    await deleteDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, presentationCopy.id);
    await deleteDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, imageBrochure.id);
    const stagedFailureBytes = Buffer.concat([pngFixture, Buffer.from("staged-failure-fixture")]);
    await assert.rejects(saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: stagedFailureBytes, originalName: "retry-stage.png" }, { afterWrite: () => { throw new Error("injected process stop after stage write"); } }));
    const stagedFailureKey = `upload:${createHash("sha256").update(stagedFailureBytes).digest("hex")}`;
    const stagedFailureOp = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetStorageOperation.findUnique({ where: { organizationId_workspaceId_idempotencyKey: { organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, idempotencyKey: stagedFailureKey } } }));
    assert.equal(stagedFailureOp?.status, "FAILED", "write interruption remains visible as a failed journal operation");
    await admin!.query("UPDATE asset_storage_operations SET status = 'PROCESSING', lease_owner = 'crashed-uploader', lease_expires_at = TIMESTAMPTZ '2000-01-01 00:00:00+00' WHERE id = $1", [stagedFailureOp!.id]);
    const stagedRecovery = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: stagedFailureBytes, originalName: "retry-stage.png" });
    assert.equal(stagedRecovery.reused, false, "retry recovers an expired upload lease and completes the staged upload");
    const renameFailureBytes = Buffer.concat([pngFixture, Buffer.from("rename-failure-fixture")]);
    await assert.rejects(saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: renameFailureBytes, originalName: "retry-rename.png" }, { afterRename: () => { throw new Error("injected process stop after file promotion"); } }));
    const renameFailureKey = `upload:${createHash("sha256").update(renameFailureBytes).digest("hex")}`;
    const renameFailureOp = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetStorageOperation.findUnique({ where: { organizationId_workspaceId_idempotencyKey: { organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, idempotencyKey: renameFailureKey } } }));
    assert.equal(renameFailureOp?.status, "FAILED");
    await admin!.query("UPDATE asset_storage_operations SET status = 'PROCESSING', lease_owner = 'crashed-uploader', lease_expires_at = TIMESTAMPTZ '2000-01-01 00:00:00+00' WHERE id = $1", [renameFailureOp!.id]);
    const renameRecovery = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: renameFailureBytes, originalName: "retry-rename.png" });
    assert.equal(renameRecovery.reused, false, "retry verifies and commits the promoted file after an expired lease");
    const commitFailureBytes = Buffer.concat([pngFixture, Buffer.from("database-commit-failure-fixture")]);
    await assert.rejects(saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: commitFailureBytes, originalName: "retry-commit.png" }, { beforeCommit: () => { throw new Error("injected transaction failure before commit"); } }));
    const commitRecovery = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: commitFailureBytes, originalName: "retry-commit.png" });
    assert.equal(commitRecovery.reused, false, "retry verifies and commits a file promoted before the failed transaction");
    const concurrentCopies = await Promise.all([
      saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: pngFixture, originalName: "cover-copy.png" }),
      saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: pngFixture, originalName: "cover-copy-2.png" }),
    ]);
    assert.ok(concurrentCopies.every((asset) => asset.id === uploadedAsset.id), "simultaneous workspace uploads reuse the unique winning asset");
    assert.equal((await listAssetVersions("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).length, 1);
    const replacementFailureBytes = Buffer.from("RIFF\x04\0\0\0WEBPreplacement-crash-recovery");
    await assert.rejects(replaceVideoAssetVersion("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id, { bytes: replacementFailureBytes, originalName: "replacement-recovery.webp" }, { afterRename: () => { throw new Error("injected interruption after replacement promotion"); } }));
    assert.deepEqual((await getVideoAssetContent("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).bytes, pngFixture, "failed replacement leaves the previous current version usable");
    const replacementChecksum = createHash("sha256").update(replacementFailureBytes).digest("hex");
    const replacementKey = `replace:${uploadedAsset.id}:${uploadedAsset.id}:${replacementChecksum}`;
    const replacementOperation = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetStorageOperation.findUnique({ where: { organizationId_workspaceId_idempotencyKey: { organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, idempotencyKey: replacementKey } } }));
    assert.equal(replacementOperation?.status, "FAILED");
    await admin!.query("UPDATE asset_storage_operations SET status = 'PROCESSING', lease_owner = 'crashed-replacer', lease_expires_at = TIMESTAMPTZ '2000-01-01 00:00:00+00' WHERE id = $1", [replacementOperation!.id]);
    const replacementRecovery = await replaceVideoAssetVersion("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id, { bytes: replacementFailureBytes, originalName: "replacement-recovery.webp" });
    assert.equal(replacementRecovery.versionNumber, 2, "replacement retry commits the promoted version after recovering its expired lease");
    const competingVersions = await Promise.allSettled([
      replaceVideoAssetVersion("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, replacementRecovery.id, { bytes: Buffer.from("RIFF\x04\0\0\0WEBP"), originalName: "replacement.webp" }),
      replaceVideoAssetVersion("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, replacementRecovery.id, { bytes: Buffer.from("RIFF\x04\0\0\0WEBP"), originalName: "replacement-again.webp" }),
    ]);
    assert.equal(competingVersions.filter((result) => result.status === "fulfilled").length, 2, `concurrent identical replacements safely reuse the committed version: ${competingVersions.map((result) => result.status === "rejected" ? String(result.reason) : "ok").join("; ")}`);
    const nextAssetVersion = competingVersions.find((result) => result.status === "fulfilled")!.status === "fulfilled" ? (competingVersions.find((result) => result.status === "fulfilled") as PromiseFulfilledResult<Awaited<ReturnType<typeof replaceVideoAssetVersion>>>).value : undefined;
    assert.ok(nextAssetVersion);
    assert.equal(nextAssetVersion.versionNumber, 3);
    assert.equal((await listAssetVersions("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).length, 3, "replacement history preserves every committed version");
    assert.equal((await listAssetVersions("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id)).filter((version) => version.isCurrent).length, 1);
    const usage = await addAssetUsage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id, "VIDEO", videoA.id);
    assert.equal((await addAssetUsage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id, "VIDEO", videoA.id)).id, usage.id, "usage creation is idempotent");
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id)).length, 1);
    await assert.rejects(deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id), /still referenced/);
    await assert.rejects(listAssetUsages("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, nextAssetVersion.id), /not found/);
    await removeAssetUsage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id, usage.id);
    await archiveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id);
    assert.equal((await listVideoAssets("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id)).length, 0, "archived versions are not offered for new work in their project");
    await archiveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id);
    await restoreVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id);
    assert.equal((await listVideoAssets("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id)).length, 1, "restoring an archive makes its current version selectable again");
    assert.deepEqual(await restoreVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id), { restored: true, currentAssetId: nextAssetVersion.id }, "retrying a completed restore is idempotent");
    await assert.rejects(deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id, { afterTombstone: () => { throw new Error("injected interruption after database tombstone"); } }));
    await readFile(join(mediaDirectory, nextAssetVersion.storageKey));
    await deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, nextAssetVersion.id);
    await assert.rejects(readFile(join(mediaDirectory, nextAssetVersion.storageKey)), /ENOENT/, "retry removes the file after a committed deletion tombstone");
    await assert.rejects(deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, stagedRecovery.id, { afterRemove: () => { throw new Error("injected interruption after physical file removal"); } }));
    await deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, stagedRecovery.id);
    assert.equal(await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.videoAsset.findFirst({ where: { id: stagedRecovery.id, organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id } })), null, "delete retry finalizes metadata after the file was already removed");
    const orphanBytes = Buffer.from("unreferenced-file-fixture");
    const orphanKey = `${randomUUID()}.png`;
    const orphanOperation = await createStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationType: "UPLOAD", idempotencyKey: `orphan-test:${randomUUID()}`, destinationStorageKey: orphanKey, expectedSha256: createHash("sha256").update(orphanBytes).digest("hex"), expectedBytes: orphanBytes.length });
    await transitionStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationId: orphanOperation.id, expectedStatus: "PENDING", status: "FAILED", error: { code: "DISK_WRITE", summary: "Injected orphan fixture." } });
    const orphanPath = join(mediaDirectory, orphanKey);
    await writeFile(orphanPath, orphanBytes);
    const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await utimes(orphanPath, oldDate, oldDate);
    await utimes(join(mediaDirectory, uploadedAsset.storageKey), oldDate, oldDate);
    const staleStageOperation = await createStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationType: "UPLOAD", idempotencyKey: `stage-orphan-test:${randomUUID()}`, destinationStorageKey: `${randomUUID()}.png` });
    await transitionStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationId: staleStageOperation.id, expectedStatus: "PENDING", status: "FAILED", error: { code: "DISK_WRITE", summary: "Injected stale staging fixture." } });
    const stagingPath = join(mediaDirectory, ".staging", `${staleStageOperation.id}.part`);
    await writeFile(stagingPath, orphanBytes);
    await utimes(stagingPath, oldDate, oldDate);
    await admin!.query("UPDATE asset_storage_operations SET updated_at = $2 WHERE id = $1", [staleStageOperation.id, oldDate]);
    const dryRunReport = await reconcileWorkspaceAssetStorage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { dryRun: true });
    assert.equal(dryRunReport.removed, 0, "dry-run reports eligible orphan files without deleting them");
    await readFile(orphanPath);
    await assert.rejects(reconcileWorkspaceAssetStorage("test-user-b", organizationB.organization.id, organizationA.workspaces[0].id, { dryRun: false }), /workspace|membership/i, "reconciliation cannot cross workspace or tenant boundaries");
    const reconcileReport = await reconcileWorkspaceAssetStorage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { dryRun: false });
    assert.ok(reconcileReport.removed >= 2, `journal-backed reconciliation removes old final and staging orphans traceable to the workspace: ${JSON.stringify(reconcileReport)}`);
    await assert.rejects(readFile(orphanPath), /ENOENT/);
    await assert.rejects(readFile(stagingPath), /ENOENT/);
    await readFile(join(mediaDirectory, uploadedAsset.storageKey));
    const interruptedOrphanKey = `${randomUUID()}.png`;
    const interruptedOrphanPath = join(mediaDirectory, interruptedOrphanKey);
    const interruptedOrphan = await createStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationType: "UPLOAD", idempotencyKey: `orphan-interruption:${randomUUID()}`, destinationStorageKey: interruptedOrphanKey });
    await transitionStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationId: interruptedOrphan.id, expectedStatus: "PENDING", status: "FAILED", error: { code: "DISK_WRITE", summary: "Injected interrupted cleanup fixture." } });
    await writeFile(interruptedOrphanPath, orphanBytes);
    await utimes(interruptedOrphanPath, oldDate, oldDate);
    const interruptedCleanup = await reconcileWorkspaceAssetStorage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { dryRun: false, afterUnlink: () => { throw new Error("injected interruption after cleanup unlink"); } });
    assert.equal(interruptedCleanup.failed, 1, "cleanup interruption remains in the per-file journal");
    await assert.rejects(readFile(interruptedOrphanPath), /ENOENT/);
    const cleanupRecovery = await reconcileWorkspaceAssetStorage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { dryRun: false });
    assert.ok(cleanupRecovery.removed >= 1, "a subsequent run completes a cleanup whose file was removed before its journal update");
    assert.equal((await listVideoAssets("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id)).length, 1);
    const assetContent = await getVideoAssetContent("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, uploadedAsset.id);
    assert.deepEqual(assetContent.bytes, pngFixture, "the protected asset endpoint source returns the original uploaded bytes");
    await assert.rejects(getVideoAssetContent("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, uploadedAsset.id), /not found in this workspace/);
    assert.equal((await listVideoProjects("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 1);
    const videoJob = await createVideoRenderJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id, "render-request-0001");
    assert.equal(videoJob.status, "WAITING_FOR_PROVIDER", "render request is retained without pretending a renderer exists");
    const duplicateVideoJob = await createVideoRenderJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id, "render-request-0001");
    assert.equal(duplicateVideoJob.id, videoJob.id, "retrying the same request key does not create a duplicate job");
    const cancelledVideoJob = await updateVideoRenderJobState("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoJob.id, "cancel");
    assert.equal(cancelledVideoJob.status, "CANCELLED");
    const failedVideoJob = await createVideoRenderJob("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id, "render-request-0002");
    await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) =>
      tx.videoRenderJob.update({ where: { id: failedVideoJob.id }, data: { status: "FAILED", errorMessage: "Safe test failure" } })
    );
    const retriedVideoJob = await updateVideoRenderJobState("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, failedVideoJob.id, "retry");
    assert.equal(retriedVideoJob.status, "WAITING_FOR_PROVIDER", "a retry returns to provider-waiting state when no renderer is configured");
    await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) =>
      tx.videoRenderJob.update({ where: { id: failedVideoJob.id }, data: { status: "QUEUED" } })
    );
    const workerUrl = `postgresql://uas_video_worker:video-worker-test-password@127.0.0.1:${port}/postgres?schema=public`;
    videoWorker = new Client({ connectionString: workerUrl, connectionTimeoutMillis: 5000 });
    await videoWorker.connect();
    const { claimNextVideoRenderJob } = await import("../lib/video-worker-queue");
    const claimedJob = await claimNextVideoRenderJob(videoWorker);
    assert.equal(claimedJob?.id, failedVideoJob.id, "the separate worker role atomically claims a queued job");
    assert.equal(claimedJob?.attempt_count, 1);
    await videoWorker.query("UPDATE video_render_jobs SET worker_lease_expires_at=now() - interval '1 second', progress=55 WHERE id=$1", [failedVideoJob.id]);
    const recoveredJob = await claimNextVideoRenderJob(videoWorker);
    assert.equal(recoveredJob?.id, failedVideoJob.id, "an expired worker lease makes interrupted work available again");
    assert.equal(recoveredJob?.attempt_count, 2, "recovery is bounded by the job attempt count and restarts from saved assets");
    await assert.rejects(videoWorker.query("SELECT title FROM video_projects"), (error: unknown) => Boolean(error && typeof error === "object" && "code" in error && error.code === "42501"), "worker credentials cannot read project content columns");
    assert.equal((await videoWorker.query("SELECT count(*)::int AS count FROM video_projects")).rows[0]?.count, 0, "worker-specific policy reads expose no project rows without tenant context");
    assert.equal((await videoWorker.query("SELECT count(*)::int AS count FROM memberships")).rows[0]?.count, 0, "worker-specific policy reads expose no memberships without tenant context");
    await assert.rejects(
      listVideoProjects("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id),
      /belong to this organization/
    );
    const hiddenVideo = await withTenantContext({ userId: "test-user-b", organizationId: organizationB.organization.id }, (tx) =>
      tx.videoProject.findUnique({ where: { id: videoA.id } })
    );
    assert.equal(hiddenVideo, null, "RLS hides another organization's video project by its known ID");
    const sharedProjectUpload = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: Buffer.from("RIFF\x05\0\0\0WEBP"), originalName: "shared-project-image.webp", projectId: videoA.id });
    const otherProjectUsage = await addAssetUsage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, sharedProjectUpload.id, "PROJECT", projectA.id);
    const unusedProjectUpload = await saveVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, { bytes: Buffer.from("RIFF\x06\0\0\0WEBP"), originalName: "unused-project-image.webp", projectId: videoA.id });
    const projectRemoval = await deleteVideoProject("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, videoA.id);
    assert.equal(projectRemoval.storageCleanupPending, false);
    assert.ok(projectRemoval.preservedAssetCount >= 1, "deletion detaches files still used outside the video project");
    assert.equal((await listVideoProjects("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 0);
    const deletedProjectAssetCount = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.videoAsset.count({ where: { organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, videoProjectId: videoA.id } }));
    assert.equal(deletedProjectAssetCount, 0, "project deletion removes ownership links from its uploads");
    const remainingVideoUsages = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetUsage.count({ where: { organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, studio: "VIDEO", recordId: videoA.id } }));
    assert.equal(remainingVideoUsages, 0, "deleting a video project removes its shared-asset usage references in the same transaction");
    const remainingVideoVersionUsages = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetUsage.count({ where: { organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, studio: "VIDEO_VERSION", recordId: { in: concurrentVideoVersions.map((version) => version.id) } } }));
    assert.equal(remainingVideoVersionUsages, 0, "deleting a video project removes all snapshot-only usage references transactionally");
    const preservedSharedImage = await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.videoAsset.findFirst({ where: { id: sharedProjectUpload.id, organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id }, select: { videoProjectId: true } }));
    assert.equal(preservedSharedImage?.videoProjectId, null, "a project-owned image still used elsewhere becomes a workspace asset instead of being removed");
    await readFile(join(mediaDirectory, sharedProjectUpload.storageKey));
    assert.equal((await listAssetUsages("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, sharedProjectUpload.id)).some((usage) => usage.id === otherProjectUsage.id), true, "an independent project usage is preserved when the video project is deleted");
    await removeAssetUsage("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, sharedProjectUpload.id, otherProjectUsage.id);
    await assert.rejects(readFile(join(mediaDirectory, unusedProjectUpload.storageKey)), /ENOENT/, "unreferenced project uploads are still cleaned up on project deletion");
    await assert.rejects(readFile(join(mediaDirectory, uploadedAsset.storageKey)), /ENOENT/, "unreferenced historical video-project media is removed after all its studio references are gone");
    await deleteVideoAsset("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, recordedVoice.id);
    const brandB = await createWorkspaceBrand("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, {
      name: "Learning Co",
      description: "Education services",
      audience: "Students",
      voice: "Supportive",
    });
    assert.equal((await listWorkspaceBrands("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 1);
    await assert.rejects(
      listWorkspaceBrands("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id),
      /belong to this organization/
    );
    const updatedBrand = await updateWorkspaceBrand("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, brandA.id, {
      name: "North Star Creative",
      description: "Updated universal brand profile",
      audience: "Growing teams",
      voice: "Clear and helpful",
    });
    assert.equal(updatedBrand?.name, "North Star Creative");
    await deleteWorkspaceBrand("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, brandA.id);
    assert.equal((await listWorkspaceBrands("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 0);
    await assert.rejects(
      deleteWorkspaceBrand("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, brandB.id),
      /belong to this organization/
    );
    assert.equal((await listProjectsForWorkspace("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).projects.length, 2);
    await assert.rejects(
      listProjectsForWorkspace("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id),
      /belong to this organization/
    );
    await assert.rejects(
      deleteProjectForWorkspace("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, projectA.id),
      /belong to this organization/
    );
    assert.equal((await listProjectsForWorkspace("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).projects.length, 2,
      "a denied cross-organization request leaves the original project unchanged");
    const hiddenProject = await withTenantContext(
      { userId: "test-user-a", organizationId: organizationA.organization.id },
      (tx) => tx.project.findUnique({ where: { id: projectB.id } })
    );
    assert.equal(hiddenProject, null, "RLS hides a known project id from a different organization");
    const draftA = await createContentDraft("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, {
      title: "Spring introduction",
      contentType: "Social post",
      body: "A universal draft written by a workspace member.",
      language: "English",
    });
    const draftB = await createContentDraft("test-user-b", organizationB.organization.id, organizationB.workspaces[0].id, {
      title: "Learning tips",
      contentType: "Blog article",
      body: "A separate organization's draft.",
      language: "English",
    });
    assert.equal((await listContentDrafts("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 2);
    await assert.rejects(
      listContentDrafts("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id),
      /belong to this organization/
    );
    await assert.rejects(
      generateContentDraftForWorkspace("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, {
        brief: "Test cross-tenant relationship", contentType: "Social post", language: "English", tone: "Neutral", projectId: projectB.id,
      }, { id: "test-provider", label: "Test provider", mode: "local", async generate() { throw new Error("must not run"); } }),
      /Project not found in this workspace/
    );
    const hiddenDraft = await withTenantContext(
      { userId: "test-user-a", organizationId: organizationA.organization.id },
      (tx) => tx.contentDraft.findUnique({ where: { id: draftB.id } })
    );
    assert.equal(hiddenDraft, null, "RLS hides another organization's draft by its known ID");
    const hiddenDesign = await withTenantContext(
      { userId: "test-user-b", organizationId: organizationB.organization.id },
      (tx) => tx.designDocument.findUnique({ where: { id: designA.id } })
    );
    assert.equal(hiddenDesign, null, "RLS hides another organization's design by its known ID");
    const updatedDraft = await updateContentDraft("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, draftA.id, {
      title: "Spring launch",
      contentType: "Campaign caption",
      body: "Edited by the workspace owner.",
      language: "English",
    });
    assert.equal(updatedDraft?.title, "Spring launch");
    await assert.rejects(
      deleteContentDraft("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id, draftB.id),
      /belong to this organization/
    );
    await deleteContentDraft("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, draftA.id);
    await deleteContentDraft("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, generatedDraft.draft.id);
    await deleteDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, designA.id);
    await deleteDesignDocument("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, designCopy.id);
    assert.equal((await listDesignDocuments("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id)).length, 0);

    const userAOrganizations = await listOrganizationsForUser("test-user-a");
    const userBOrganizations = await listOrganizationsForUser("test-user-b");
    assert.equal(userAOrganizations.length, 2, "one user can belong to multiple organizations");
    assert.equal(userBOrganizations.length, 1);
    assert.ok(userAOrganizations.every((organization) => organization.id !== organizationB.organization.id));
    assert.equal(organizationA.membership.role, "OWNER");

    const foreignWorkspace = await withTenantContext(
      { userId: "test-user-a", organizationId: organizationA.organization.id },
      (tx) => tx.workspace.findUnique({ where: { id: organizationB.workspaces[0].id } })
    );
    assert.equal(foreignWorkspace, null, "RLS hides another organization's workspace even when its id is known");
    await assert.rejects(
      withTenantContext(
        { userId: "test-user-a", organizationId: organizationA.organization.id },
        (tx) => tx.workspace.update({
          where: { id: organizationB.workspaces[0].id },
          data: { name: "Unauthorized change" },
        })
      ),
      "RLS must reject an update to another organization's row"
    );

    await assert.rejects(
      createWorkspaceForUser("test-user-a", organizationB.organization.id, "Should be denied"),
      /owner or admin role/
    );

    await updateWorkspaceIndustry("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, {
      selectionType: "CUSTOM_INDUSTRY",
      customIndustryName: "Climate Technology",
    });
    const updatedOrganizations = await listOrganizationsForUser("test-user-a");
    const updatedWorkspace = updatedOrganizations.find((organization) => organization.id === organizationA.organization.id)?.workspaces[0];
    assert.equal(updatedWorkspace?.industry?.customIndustryName, "Climate Technology", "industry preferences can be changed later");

    process.env.BETTER_AUTH_SECRET = "test-only-secret-that-is-long-enough-for-better-auth-123456";
    process.env.BETTER_AUTH_URL = "http://localhost:3000";
    process.env.ACCOUNT_EMAIL_MODE = "console";
    const emailMessages: string[] = [];
    const originalConsoleInfo = console.info;
    console.info = (...parts: unknown[]) => emailMessages.push(parts.join(" "));
    try {
      const authRoute = await import("../app/api/auth/[...all]/route");
      const signUpResponse = await authRoute.POST(new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "New Customer", email: "new-customer@example.test", password: "correct-horse-battery-staple-2026", callbackURL: "/onboarding" }),
      }));
      assert.equal(signUpResponse.status, 200, await signUpResponse.clone().text());
      const verificationMessage = emailMessages.find((message) => message.includes("[account-email:verify]"));
      const verificationUrl = verificationMessage?.match(/https?:\/\/\S+/)?.[0];
      assert.ok(verificationUrl, "the local email adapter provides a verification link during tests");
      const verificationResponse = await authRoute.GET(new Request(verificationUrl));
      assert.ok([302, 303, 307].includes(verificationResponse.status), "verification link is accepted and redirects");

      const signInResponse = await authRoute.POST(new Request("http://localhost:3000/api/auth/sign-in/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ email: "new-customer@example.test", password: "correct-horse-battery-staple-2026", callbackURL: "/workspaces" }),
      }));
      assert.equal(signInResponse.status, 200, await signInResponse.clone().text());
      const setCookies = signInResponse.headers.getSetCookie();
      const sessionCookie = setCookies.map((cookie) => cookie.split(";", 1)[0]).join("; ");
      assert.ok(sessionCookie, "successful sign in returns an HTTP-only session cookie");

      const { GET: organizationsGet, POST: organizationsPost } = await import("../app/api/account/organizations/route");
      const unauthorized = await organizationsGet(new Request("http://localhost:3000/api/account/organizations"));
      assert.equal(unauthorized.status, 401, "organization data requires a signed-in user");
      const crossOrigin = await organizationsPost(new Request("http://localhost:3000/api/account/organizations", {
        method: "POST",
        headers: { cookie: "irrelevant=session", "content-type": "application/json", origin: "https://untrusted.example" },
        body: JSON.stringify({ name: "Cross Origin", workspaceName: "Denied", selectionType: "GENERAL_BUSINESS" }),
      }));
      assert.equal(crossOrigin.status, 403, "organization changes reject requests from untrusted origins");
      const onboarded = await organizationsPost(new Request("http://localhost:3000/api/account/organizations", {
        method: "POST",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Verified Customer", workspaceName: "General Workspace", selectionType: "GENERAL_BUSINESS" }),
      }));
      assert.equal(onboarded.status, 201, await onboarded.clone().text());
      const onboardedOrganization = (await onboarded.json()).organization;
      const onboardedOrganizationId = onboardedOrganization.organization.id;
      assert.equal(onboardedOrganization.membership.role, "OWNER");
      assert.equal(onboardedOrganization.workspaces[0].industry.selectionType, "GENERAL_BUSINESS");

      const secondOrganizationResponse = await organizationsPost(new Request("http://localhost:3000/api/account/organizations", {
        method: "POST",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Another Customer Account", workspaceName: "Custom Workspace", selectionType: "CUSTOM_INDUSTRY", customIndustryName: "Urban Farming" }),
      }));
      assert.equal(secondOrganizationResponse.status, 201, await secondOrganizationResponse.clone().text());
      const secondOrganization = (await secondOrganizationResponse.json()).organization;
      assert.equal(secondOrganization.workspaces[0].industry.customIndustryName, "Urban Farming");

      const projectRoute = await import("../app/api/organizations/[organizationId]/workspaces/[workspaceId]/projects/route");
      assert.equal((await projectRoute.GET(new Request("http://localhost:3000/api/projects"), {
        params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id }),
      })).status, 401, "project APIs require a signed-in user");
      const createdProjectResponse = await projectRoute.POST(new Request("http://localhost:3000/api/projects", {
        method: "POST",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({
          name: "Customer launch brief",
          industry: "General Business",
          brand: "Verified Customer",
          audience: "Business customers",
          language: "English",
          contentTypes: ["Social posts"],
          frequency: "Weekly",
        }),
      }), { params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id }) });
      assert.equal(createdProjectResponse.status, 201, await createdProjectResponse.clone().text());
      const createdProject = (await createdProjectResponse.json()).project;
      assert.equal(createdProject.name, "Customer launch brief");
      const importRoute = await import("../app/api/organizations/[organizationId]/workspaces/[workspaceId]/projects/import-local/route");
      const importRouteContext = { params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id }) };
      const localProject = {
        id: 1700000000003,
        name: "Imported from local browser",
        industry: "General Business",
        brand: "Verified Customer",
        audience: "Business customers",
        language: "English",
        contentTypes: ["Social posts"],
        frequency: "Weekly",
      };
      assert.equal((await importRoute.POST(new Request("http://localhost:3000/api/projects/import-local", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify([localProject]),
      }), importRouteContext)).status, 401, "the import API requires a signed-in user");
      const localImportResponse = await importRoute.POST(new Request("http://localhost:3000/api/projects/import-local", {
        method: "POST",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify([localProject]),
      }), importRouteContext);
      assert.equal(localImportResponse.status, 200, await localImportResponse.clone().text());
      assert.equal((await localImportResponse.json()).importedCount, 1);
      const localReimportResponse = await importRoute.POST(new Request("http://localhost:3000/api/projects/import-local", {
        method: "POST",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify([localProject]),
      }), importRouteContext);
      assert.equal((await localReimportResponse.json()).skippedCount, 1, "API retries are idempotent");
      const projectsResponse = await projectRoute.GET(new Request("http://localhost:3000/api/projects", {
        headers: { cookie: sessionCookie },
      }), {
        params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id }),
      });
      assert.equal(projectsResponse.status, 200);
      assert.equal((await projectsResponse.json()).projects.length, 2);
      const projectDeleteRoute = await import("../app/api/organizations/[organizationId]/workspaces/[workspaceId]/projects/[projectId]/route");
      const deletedProjectResponse = await projectDeleteRoute.DELETE(new Request("http://localhost:3000/api/projects", {
        method: "DELETE",
        headers: { cookie: sessionCookie, origin: "http://localhost:3000" },
      }), { params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id, projectId: createdProject.id }) });
      assert.equal(deletedProjectResponse.status, 200);
      const remainingProjects = await projectRoute.GET(new Request("http://localhost:3000/api/projects", {
        headers: { cookie: sessionCookie },
      }), {
        params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id }),
      });
      assert.equal((await remainingProjects.json()).projects.length, 1);

      const brandRoute = await import("../app/api/organizations/[organizationId]/workspaces/[workspaceId]/brands/route");
      const brandRouteContext = { params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id }) };
      assert.equal((await brandRoute.GET(new Request("http://localhost:3000/api/brands"), brandRouteContext)).status, 401);
      const createdBrandResponse = await brandRoute.POST(new Request("http://localhost:3000/api/brands", {
        method: "POST",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Universal Example Brand", description: "A test profile", audience: "Small teams", voice: "Clear and useful" }),
      }), brandRouteContext);
      assert.equal(createdBrandResponse.status, 201, await createdBrandResponse.clone().text());
      const createdBrand = (await createdBrandResponse.json()).brand;
      const brandItemRoute = await import("../app/api/organizations/[organizationId]/workspaces/[workspaceId]/brands/[brandId]/route");
      const brandRouteParams = await brandRouteContext.params;
      const brandItemContext = { params: Promise.resolve({ ...brandRouteParams, brandId: createdBrand.id }) };
      const updatedBrandResponse = await brandItemRoute.PATCH(new Request("http://localhost:3000/api/brands", {
        method: "PATCH",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ name: "Updated Universal Example", description: "Updated profile", audience: "Growing teams", voice: "Warm" }),
      }), brandItemContext);
      assert.equal(updatedBrandResponse.status, 200);
      assert.equal((await updatedBrandResponse.json()).brand.name, "Updated Universal Example");
      const brandsListResponse = await brandRoute.GET(new Request("http://localhost:3000/api/brands", { headers: { cookie: sessionCookie } }), brandRouteContext);
      assert.equal((await brandsListResponse.json()).brands.length, 1);
      const deletedBrandResponse = await brandItemRoute.DELETE(new Request("http://localhost:3000/api/brands", {
        method: "DELETE",
        headers: { cookie: sessionCookie, origin: "http://localhost:3000" },
      }), brandItemContext);
      assert.equal(deletedBrandResponse.status, 200);

      const contentDraftRoute = await import("../app/api/organizations/[organizationId]/workspaces/[workspaceId]/content-drafts/route");
      const contentDraftRouteContext = { params: Promise.resolve({ organizationId: onboardedOrganizationId, workspaceId: onboardedOrganization.workspaces[0].id }) };
      assert.equal((await contentDraftRoute.GET(new Request("http://localhost:3000/api/content-drafts"), contentDraftRouteContext)).status, 401);
      const createdDraftResponse = await contentDraftRoute.POST(new Request("http://localhost:3000/api/content-drafts", {
        method: "POST",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ title: "Launch caption", contentType: "Social caption", body: "A real saved draft.", language: "English" }),
      }), contentDraftRouteContext);
      assert.equal(createdDraftResponse.status, 201, await createdDraftResponse.clone().text());
      const createdDraft = (await createdDraftResponse.json()).draft;
      const contentDraftItemRoute = await import("../app/api/organizations/[organizationId]/workspaces/[workspaceId]/content-drafts/[draftId]/route");
      const contentDraftRouteParams = await contentDraftRouteContext.params;
      const contentDraftItemContext = { params: Promise.resolve({ ...contentDraftRouteParams, draftId: createdDraft.id }) };
      const updatedDraftResponse = await contentDraftItemRoute.PATCH(new Request("http://localhost:3000/api/content-drafts", {
        method: "PATCH",
        headers: { cookie: sessionCookie, "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ title: "Updated launch caption", contentType: "Social caption", body: "Updated draft body.", language: "English" }),
      }), contentDraftItemContext);
      assert.equal(updatedDraftResponse.status, 200);
      assert.equal((await updatedDraftResponse.json()).draft.title, "Updated launch caption");
      const contentDraftList = await contentDraftRoute.GET(new Request("http://localhost:3000/api/content-drafts", { headers: { cookie: sessionCookie } }), contentDraftRouteContext);
      assert.equal((await contentDraftList.json()).drafts.length, 1);
      const deletedDraftResponse = await contentDraftItemRoute.DELETE(new Request("http://localhost:3000/api/content-drafts", {
        method: "DELETE",
        headers: { cookie: sessionCookie, origin: "http://localhost:3000" },
      }), contentDraftItemContext);
      assert.equal(deletedDraftResponse.status, 200);
    } finally {
      console.info = originalConsoleInfo;
    }

    await admin.query(
      "INSERT INTO memberships (organization_id, user_id, role, created_at, updated_at) VALUES ($1, 'test-member-a', 'MEMBER', now(), now())",
      [organizationA.organization.id]
    );
    await assert.rejects(
      createWorkspaceBrand("test-member-a", organizationA.organization.id, organizationA.workspaces[0].id, { name: "Forbidden brand" }),
      /owner or admin/i
    );
    await assert.rejects(
      createWorkspaceForUser("test-member-a", organizationA.organization.id, "Member cannot create workspaces"),
      /owner or admin role/
    );
    const memberDraft = await createContentDraft("test-member-a", organizationA.organization.id, organizationA.workspaces[0].id, {
      title: "Member content",
      contentType: "Social post",
      body: "Workspace members can collaborate on drafts.",
      language: "English",
    });
    assert.equal((await listContentDrafts("test-member-a", organizationA.organization.id, organizationA.workspaces[0].id))[0].id, memberDraft.id);

    const { claimStorageOperations, listStorageOperations, retryStorageOperation } = await import("../features/assets/storage-operations");
    const operationInput = { userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationType: "UPLOAD" as const, idempotencyKey: "journal-upload-1", destinationStorageKey: `${randomUUID()}.jpg`, expectedSha256: "a".repeat(64), expectedBytes: 16 };
    const operation = await createStorageOperation(operationInput);
    assert.equal((await createStorageOperation(operationInput)).id, operation.id, "journal idempotency key returns the original operation");
    const tenantLocalOperation = await createStorageOperation({ ...operationInput, userId: "test-user-b", organizationId: organizationB.organization.id, workspaceId: organizationB.workspaces[0].id });
    assert.notEqual(tenantLocalOperation.id, operation.id, "the same idempotency key in another workspace creates a separate private operation");
    await assert.rejects(transitionStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationId: operation.id, expectedStatus: "PENDING", status: "COMPLETED" }), /Invalid storage operation state transition/);
    const secondOperation = await createStorageOperation({ ...operationInput, idempotencyKey: "journal-upload-2", destinationStorageKey: `${randomUUID()}.png` });
    const claims = await Promise.all([
      claimStorageOperations("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, "worker-a", 1),
      claimStorageOperations("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, "worker-b", 1),
    ]);
    const claimedIds = claims.flat().map((claimed) => claimed.id);
    assert.equal(new Set(claimedIds).size, 2, "concurrent claims lease distinct journal rows");
    const claimed = claims.flat().find((item) => item.id === operation.id)!;
    const failed = await transitionStorageOperation({ userId: "test-user-a", organizationId: organizationA.organization.id, workspaceId: organizationA.workspaces[0].id, operationId: claimed.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner: claimed.leaseOwner ?? "worker-a", error: { code: "DISK_WRITE", summary: "C:\\secret\\private path" } });
    assert.equal(failed.safeErrorSummary?.includes("secret"), false, "safe summaries do not expose paths supplied in internal errors");
    assert.equal("destinationStorageKey" in failed, false, "admin list DTO does not expose storage keys");
    const retried = await retryStorageOperation("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, failed.id);
    assert.equal(retried.status, "PENDING");
    assert.equal(retried.attemptCount, 1, "retry preserves attempt history");
    await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetStorageOperation.update({ where: { id: secondOperation.id }, data: { leaseExpiresAt: new Date(Date.now() - 1000) } }));
    const recovered = await claimStorageOperations("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, "worker-recovery", 2);
    assert.ok(recovered.some((item) => item.id === secondOperation.id), "expired processing lease is reclaimable");
    const boundedOperation = await createStorageOperation({ ...operationInput, idempotencyKey: "journal-bounded-attempts", destinationStorageKey: `${randomUUID()}.jpg` });
    await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetStorageOperation.update({ where: { id: boundedOperation.id }, data: { maxAttempts: 1 } }));
    const boundedClaim = await claimStorageOperations("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, "worker-limited", 5);
    assert.ok(boundedClaim.some((item) => item.id === boundedOperation.id));
    await withTenantContext({ userId: "test-user-a", organizationId: organizationA.organization.id }, (tx) => tx.assetStorageOperation.update({ where: { id: boundedOperation.id }, data: { leaseExpiresAt: new Date(Date.now() - 1000) } }));
    await claimStorageOperations("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, "worker-limited", 5);
    assert.equal((await listStorageOperations("test-user-a", organizationA.organization.id, organizationA.workspaces[0].id, "FAILED")).find((item) => item.id === boundedOperation.id)?.safeErrorCode, "ATTEMPTS_EXHAUSTED");
    await assert.rejects(listStorageOperations("test-member-a", organizationA.organization.id, organizationA.workspaces[0].id), /owners and admins/);
    await assert.rejects(listStorageOperations("test-user-a", organizationB.organization.id, organizationB.workspaces[0].id), /belong to this organization/);

    await withTenantContext(
      { userId: "test-user-a", organizationId: organizationA.organization.id },
      (tx) => tx.workspace.findMany()
    );
    const withoutContext = await databaseModule.getDatabase().workspace.findMany();
    assert.equal(withoutContext.length, 0, "transaction-local tenant context does not leak to the next pooled request");

    await assert.rejects(
      createOrganizationForUser("test-user-a", {
        name: "Invalid Custom",
        workspaceName: "No Industry",
        selectionType: "CUSTOM_INDUSTRY",
      }),
      /custom industry name/
    );
    assert.equal((await listOrganizationsForUser("test-user-a")).length, 2, "a failed onboarding attempt creates no partial tenant");
    assert.notEqual(organizationASecond.organization.id, organizationA.organization.id);

    appPool = new Client({ connectionString: appUrl, connectionTimeoutMillis: 5000 });
    await appPool.connect();
    await appPool.query("SET ROLE uas_test_runtime");
    const noContextRows = await appPool.query("SELECT count(*)::int AS count FROM organizations");
    assert.equal(noContextRows.rows[0].count, 0, "the non-superuser runtime role sees no tenant rows without a context");
    const noContextProjects = await appPool.query("SELECT count(*)::int AS count FROM projects");
    assert.equal(noContextProjects.rows[0].count, 0, "the non-superuser runtime role sees no projects without a tenant context");
    const noContextBrands = await appPool.query("SELECT count(*)::int AS count FROM brands");
    assert.equal(noContextBrands.rows[0].count, 0, "the non-superuser runtime role sees no brands without a tenant context");
    const noContextDrafts = await appPool.query("SELECT count(*)::int AS count FROM content_drafts");
    assert.equal(noContextDrafts.rows[0].count, 0, "the non-superuser runtime role sees no content drafts without a tenant context");
    const noContextAssets = await appPool.query("SELECT count(*)::int AS count FROM video_assets");
    assert.equal(noContextAssets.rows[0].count, 0, "the non-superuser runtime role sees no video assets without a tenant context");
    assert.equal((await appPool.query("SELECT count(*)::int AS count FROM asset_storage_operations")).rows[0]?.count, 0, "RLS hides journal rows without tenant context");
    const migrationFile = await readFile(
      resolve("prisma/migrations/202611170001_phase1_identity_tenants/migration.sql"),
      "utf8"
    );
    assert.match(migrationFile, /FORCE ROW LEVEL SECURITY/);
  } finally {
    await closeImageWorkerPool().catch(() => undefined);
    await appPool?.end().catch(() => undefined);
    await videoWorker?.end().catch(() => undefined);
    await appDb?.closeDatabase().catch(() => undefined);
    await admin?.end().catch(() => undefined);
    await embedded.stop().catch(() => undefined);
    if (previousMediaRoot === undefined) delete process.env.LOCAL_MEDIA_ROOT; else process.env.LOCAL_MEDIA_ROOT = previousMediaRoot;
    if (previousImageWorkerDatabaseUrl === undefined) delete process.env.IMAGE_GENERATION_WORKER_DATABASE_URL; else process.env.IMAGE_GENERATION_WORKER_DATABASE_URL = previousImageWorkerDatabaseUrl;
    await rm(mediaDirectory, { recursive: true, force: true });
  }
});
