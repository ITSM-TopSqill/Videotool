import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { copyFile, mkdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { withTenantContext } from "@/lib/tenant-context";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { validateOfficeArchive } from "@/features/assets/office-archive-validation";
import { createStorageOperation, transitionStorageOperation } from "@/features/assets/storage-operations";
import type { Prisma } from "@/src/generated/prisma/client";

export const MAX_VIDEO_ASSET_BYTES = 100 * 1024 * 1024;
const mimeExtensions: Record<string, string> = {
  "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp",
  "video/mp4": ".mp4", "video/webm": ".webm", "audio/mpeg": ".mp3",
  "audio/wav": ".wav", "audio/ogg": ".ogg", "audio/flac": ".flac",
  "audio/mp4": ".m4a",
  "application/pdf": ".pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
};

const AUDIO_MP4_BRANDS = new Set(["M4A ", "M4B ", "M4P ", "mp4a"]);

export function detectVideoAssetMime(bytes: Uint8Array): string | null {
  if (bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && Buffer.from(bytes.subarray(1, 4)).toString() === "PNG") return "image/png";
  if (Buffer.from(bytes.subarray(0, 4)).toString() === "RIFF" && Buffer.from(bytes.subarray(8, 12)).toString() === "WEBP") return "image/webp";
  if (Buffer.from(bytes.subarray(4, 8)).toString() === "ftyp") {
    const brand = Buffer.from(bytes.subarray(8, 12)).toString("latin1");
    if (AUDIO_MP4_BRANDS.has(brand)) return "audio/mp4";
    return "video/mp4";
  }
  if (Buffer.from(bytes.subarray(0, 4)).toString("hex") === "1a45dfa3") return "video/webm";
  if (Buffer.from(bytes.subarray(0, 4)).toString() === "RIFF" && Buffer.from(bytes.subarray(8, 12)).toString() === "WAVE") return "audio/wav";
  if (Buffer.from(bytes.subarray(0, 4)).toString() === "fLaC") return "audio/flac";
  if (Buffer.from(bytes.subarray(0, 4)).toString() === "OggS") return "audio/ogg";
  if (Buffer.from(bytes.subarray(0, 3)).toString() === "ID3" || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)) return "audio/mpeg";
  if (Buffer.from(bytes.subarray(0, 5)).toString() === "%PDF-" && bytes.length >= 32) {
    const sample = Buffer.from(bytes).toString("latin1");
    if (sample.includes("/Type /Catalog") && sample.trimEnd().endsWith("%%EOF")) return "application/pdf";
    return null;
  }
  if (Buffer.from(bytes.subarray(0, 4)).toString("hex") === "504b0304") {
    try { return validateOfficeArchive(bytes, "docx"); } catch { /* Try the other OOXML package type. */ }
    try { return validateOfficeArchive(bytes, "pptx"); } catch { return null; }
  }
  return null;
}

function mediaRoot() {
  const configured = process.env.LOCAL_MEDIA_ROOT?.trim();
  return path.resolve(configured || path.join(process.cwd(), ".local-media"));
}
function filePath(storageKey: string) {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm|mp3|wav|ogg|flac|m4a|pdf|docx|pptx)$/i.test(storageKey)) throw new Error("Invalid media storage key.");
  return path.join(mediaRoot(), storageKey);
}
function stagedFilePath(operationId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(operationId)) throw new Error("Invalid storage operation identifier.");
  return path.join(mediaRoot(), ".staging", `${operationId}.part`);
}
async function fileExists(target: string) { try { await stat(target); return true; } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return false; throw error; } }
async function verifyPath(target: string, checksum: string, size: number) {
  const info = await stat(target);
  if (!info.isFile() || info.size !== size) throw new Error("The staged upload does not match its expected size.");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(target)) hash.update(chunk as Buffer);
  if (hash.digest("hex") !== checksum) throw new Error("The staged upload failed its integrity check.");
}
export interface AssetUploadStorageDriver {
  ensureStaging(path: string): Promise<void>;
  exists(path: string): Promise<boolean>;
  writeExclusive(path: string, bytes: Uint8Array): Promise<void>;
  verify(path: string, checksum: string, size: number): Promise<void>;
  promote(source: string, destination: string): Promise<void>;
  remove(path: string): Promise<void>;
}
const localUploadStorage: AssetUploadStorageDriver = {
  ensureStaging: (target) => mkdir(path.dirname(target), { recursive: true }).then(() => undefined),
  exists: fileExists,
  writeExclusive: (target, bytes) => writeFile(target, bytes, { flag: "wx" }),
  verify: verifyPath,
  promote: rename,
  remove: (target) => unlink(target),
};

export function resolveVideoAssetFilePath(storageKey: string) { return filePath(storageKey); }
export function resolveVideoAssetStagingPath(operationId: string) { return stagedFilePath(operationId); }

export async function verifyStoredVideoAsset(storageKey: string, checksumSha256: string, expectedSize: number) {
  const storagePath = filePath(storageKey);
  const fileStat = await stat(storagePath);
  if (!fileStat.isFile() || fileStat.size !== expectedSize) throw new Error("The stored media file failed its size integrity check.");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(storagePath)) hash.update(chunk as Buffer);
  if (hash.digest("hex") !== checksumSha256) throw new Error("The stored media file failed its checksum integrity check.");
  return storagePath;
}

async function assertNoReconciliationLock(userId: string, organizationId: string, workspaceId: string, storageKey: string, ownOperationId: string) {
  const lock = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { organizationId, workspaceId, id: { not: ownOperationId }, operationType: "RECONCILIATION", status: { in: ["PENDING", "PROCESSING"] }, OR: [{ sourceStorageKey: storageKey }, { destinationStorageKey: storageKey }] }, select: { id: true } }));
  if (lock) throw new Error("This file is undergoing workspace storage cleanup. Retry the upload shortly.");
}

export async function saveVideoAsset(userId: string, organizationId: string, workspaceId: string, input: { bytes: Uint8Array; originalName: string; projectId?: string; description?: string; tags?: string[] }, testOptions: { storage?: AssetUploadStorageDriver; afterWrite?: () => void; afterRename?: () => void; beforeCommit?: () => void } = {}) {
  if (!input.bytes.length || input.bytes.length > MAX_VIDEO_ASSET_BYTES) throw new Error("Media files must be smaller than 100 MB and cannot be empty.");
  const mimeType = detectVideoAssetMime(input.bytes);
  if (!mimeType) throw new Error("This file is not a supported image, video, or audio format.");
  const checksumSha256 = createHash("sha256").update(input.bytes).digest("hex");
  let id: string = randomUUID();
  let storageKey = `${id}${mimeExtensions[mimeType]}`;
  const safeName = path.basename(input.originalName).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 180) || `media${mimeExtensions[mimeType]}`;
  let destination = filePath(storageKey);
  let versionGroupId: string = randomUUID();
  const tags = [...new Set((input.tags ?? []).map((tag) => tag.trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
  let operation = await createStorageOperation({
    userId, organizationId, workspaceId, operationType: "UPLOAD", idempotencyKey: `upload:${checksumSha256}`,
    assetId: id, versionGroupId, destinationStorageKey: storageKey, expectedSha256: checksumSha256, expectedBytes: input.bytes.length,
    metadata: { originalName: safeName, mimeType, projectId: input.projectId ?? null, description: (input.description ?? "").trim().slice(0, 500), tags } as Prisma.InputJsonValue,
  });
  id = operation.assetId ?? id;
  storageKey = operation.destinationStorageKey ?? storageKey;
  destination = filePath(storageKey);
  versionGroupId = operation.versionGroupId ?? versionGroupId;
  const tempPath = stagedFilePath(operation.id);
  const storage = testOptions.storage ?? localUploadStorage;
  let leaseOwner: string | undefined;
  if (operation.status === "COMPLETED") {
    const existing = await withTenantContext({ userId, organizationId }, async (tx) => { await assertWorkspaceMember(tx, userId, organizationId, workspaceId); return tx.videoAsset.findFirst({ where: { id: operation.assetId!, organizationId, workspaceId } }); });
    if (existing) return { ...existing, sizeBytes: Number(existing.sizeBytes), reused: operation.assetId !== id };
  }
  try {
    if (operation.status === "FAILED") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "FAILED", status: "PENDING" });
    if (operation.status === "PROCESSING" && operation.leaseExpiresAt && operation.leaseExpiresAt > new Date()) {
      for (let attempt = 0; attempt < 50; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const current = await withTenantContext({ userId, organizationId }, async (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
        if (current) operation = current;
        if (current?.status === "COMPLETED" && current.assetId) {
          const completedAsset = await withTenantContext({ userId, organizationId }, async (tx) => tx.videoAsset.findFirst({ where: { id: current.assetId!, organizationId, workspaceId } }));
          if (completedAsset) return { ...completedAsset, sizeBytes: Number(completedAsset.sizeBytes), reused: true };
        }
        if (current?.status === "FAILED") break;
        if (current?.status === "PROCESSING" && current.leaseExpiresAt && current.leaseExpiresAt <= new Date()) break;
      }
      const current = await withTenantContext({ userId, organizationId }, async (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
      if (current) operation = current;
      if (current?.status === "PROCESSING" && current.leaseExpiresAt && current.leaseExpiresAt > new Date()) throw new Error("This upload is still being processed. Retry using the same file shortly.");
      if (current?.status === "COMPLETED" && current.assetId) {
        const completedAsset = await withTenantContext({ userId, organizationId }, async (tx) => tx.videoAsset.findFirst({ where: { id: current.assetId!, organizationId, workspaceId } }));
        if (completedAsset) return { ...completedAsset, sizeBytes: Number(completedAsset.sizeBytes), reused: true };
      }
    }
    if (operation.status === "PROCESSING") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "PENDING", leaseOwner: operation.leaseOwner ?? undefined });
    leaseOwner = randomUUID();
    try {
      await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PENDING", status: "PROCESSING", leaseOwner });
    } catch (error) {
      const raced = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
      if (raced?.status !== "PROCESSING" || !raced.leaseExpiresAt || raced.leaseExpiresAt <= new Date()) throw error;
      for (let attempt = 0; attempt < 50; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const latest = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
        if (latest?.status === "COMPLETED") {
          const current = await withTenantContext({ userId, organizationId }, (tx) => tx.videoAsset.findFirst({ where: { organizationId, workspaceId, versionGroupId, checksumSha256, isCurrent: true } }));
          if (current) return { ...current, sizeBytes: Number(current.sizeBytes), reused: true };
        }
        if (latest?.status === "FAILED" || (latest?.status === "PROCESSING" && latest.leaseExpiresAt && latest.leaseExpiresAt <= new Date())) break;
      }
      throw new Error("This upload is still being processed. Retry using the same file shortly.");
    }
    await assertNoReconciliationLock(userId, organizationId, workspaceId, storageKey, operation.id);
    const existing = await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      if (input.projectId && !await tx.videoProject.findFirst({ where: { id: input.projectId, organizationId, workspaceId }, select: { id: true } })) throw new Error("Video project not found in this workspace.");
      return tx.videoAsset.findFirst({ where: { organizationId, workspaceId, checksumSha256, category: "UPLOAD", isCurrent: true, archivedAt: null } });
    });
    if (existing) {
      await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "COMPLETED", leaseOwner });
      if (await storage.exists(tempPath)) await storage.remove(tempPath);
      if (await storage.exists(destination)) await storage.remove(destination);
      return { ...existing, sizeBytes: Number(existing.sizeBytes), reused: true };
    }
    await storage.ensureStaging(tempPath);
    if (await storage.exists(destination)) await storage.verify(destination, checksumSha256, input.bytes.length);
    else {
      if (!(await storage.exists(tempPath))) await storage.writeExclusive(tempPath, input.bytes);
      testOptions.afterWrite?.();
      await storage.verify(tempPath, checksumSha256, input.bytes.length);
      await storage.promote(tempPath, destination);
      testOptions.afterRename?.();
    }
    await storage.verify(destination, checksumSha256, input.bytes.length);
    const result = await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      const winner = await tx.videoAsset.findFirst({ where: { organizationId, workspaceId, checksumSha256, category: "UPLOAD", isCurrent: true, archivedAt: null } });
      if (winner) {
        const operationCompleted = await tx.assetStorageOperation.updateMany({ where: { id: operation.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner, leaseExpiresAt: { gt: new Date() } }, data: { assetId: winner.id, status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
        if (!operationCompleted.count) throw new Error("Upload lease expired before commit.");
        return { asset: winner, reused: true };
      }
      const asset = await tx.videoAsset.create({ data: {
        id, organizationId, workspaceId, videoProjectId: input.projectId ?? null, category: "UPLOAD", originalName: safeName, storageKey, mimeType,
        sizeBytes: BigInt(input.bytes.length), checksumSha256, createdByUserId: userId, description: (input.description ?? "").trim().slice(0, 500), tags, versionGroupId,
      } });
      testOptions.beforeCommit?.();
      const operationCompleted = await tx.assetStorageOperation.updateMany({ where: { id: operation.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner, leaseExpiresAt: { gt: new Date() } }, data: { status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
      if (!operationCompleted.count) throw new Error("Upload lease expired before commit.");
      return { asset, reused: false };
    });
    if (result.reused && await storage.exists(destination)) await storage.remove(destination);
    return { ...result.asset, sizeBytes: Number(result.asset.sizeBytes), reused: result.reused };
  } catch (error) {
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner, error: { code: "DISK_WRITE", summary: "Upload processing failed." } }).catch(() => undefined);
    throw error;
  }
}

export async function replaceVideoAssetVersion(userId: string, organizationId: string, workspaceId: string, assetId: string, input: { bytes: Uint8Array; originalName: string }, testOptions: { storage?: AssetUploadStorageDriver; afterWrite?: () => void; afterRename?: () => void; beforeCommit?: () => void } = {}) {
  if (!input.bytes.length || input.bytes.length > MAX_VIDEO_ASSET_BYTES) throw new Error("Media files must be smaller than 100 MB and cannot be empty.");
  const mimeType = detectVideoAssetMime(input.bytes);
  if (!mimeType) throw new Error("This file is not a supported or valid media/document file.");
  const checksumSha256 = createHash("sha256").update(input.bytes).digest("hex");
  const original = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId, isCurrent: true, archivedAt: null } });
  });
  if (!original) throw new Error("Current asset version was not found in this workspace.");
  if (original.checksumSha256 === checksumSha256) return { ...original, sizeBytes: Number(original.sizeBytes), reused: true };
  const versionGroupId = original.versionGroupId ?? original.id;
  const id = randomUUID();
  const proposedKey = `${id}${mimeExtensions[mimeType]}`;
  let operation = await createStorageOperation({
    userId, organizationId, workspaceId, operationType: "REPLACEMENT",
    idempotencyKey: `replace:${assetId}:${original.id}:${checksumSha256}`,
    assetId, versionGroupId, sourceStorageKey: original.storageKey,
    destinationStorageKey: proposedKey, expectedSha256: checksumSha256, expectedBytes: input.bytes.length,
    metadata: { originalName: path.basename(input.originalName).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 180) || original.originalName, mimeType } as Prisma.InputJsonValue,
  });
  const storageKey = operation.destinationStorageKey ?? proposedKey;
  const destination = filePath(storageKey);
  const tempPath = stagedFilePath(operation.id);
  const storage = testOptions.storage ?? localUploadStorage;
  let leaseOwner: string | undefined;
  if (operation.status === "COMPLETED") {
    const current = await withTenantContext({ userId, organizationId }, async (tx) => tx.videoAsset.findFirst({ where: { organizationId, workspaceId, versionGroupId, checksumSha256, isCurrent: true } }));
    if (current) return { ...current, sizeBytes: Number(current.sizeBytes), reused: true };
  }
  try {
    if (operation.status === "FAILED") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "FAILED", status: "PENDING" });
    if (operation.status === "PROCESSING" && operation.leaseExpiresAt && operation.leaseExpiresAt > new Date()) {
      for (let attempt = 0; attempt < 50; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const currentOperation = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
        if (currentOperation) operation = currentOperation;
        if (currentOperation?.status === "COMPLETED") {
          const current = await withTenantContext({ userId, organizationId }, (tx) => tx.videoAsset.findFirst({ where: { organizationId, workspaceId, versionGroupId, checksumSha256, isCurrent: true } }));
          if (current) return { ...current, sizeBytes: Number(current.sizeBytes), reused: true };
        }
        if (currentOperation?.status === "FAILED" || (currentOperation?.status === "PROCESSING" && currentOperation.leaseExpiresAt && currentOperation.leaseExpiresAt <= new Date())) break;
      }
      const currentOperation = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
      if (currentOperation) operation = currentOperation;
      if (operation.status === "PROCESSING" && operation.leaseExpiresAt && operation.leaseExpiresAt > new Date()) throw new Error("This replacement is still being processed. Retry shortly.");
    }
    if (operation.status === "PROCESSING") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "PENDING", leaseOwner: operation.leaseOwner ?? undefined });
    leaseOwner = randomUUID();
    try {
      await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PENDING", status: "PROCESSING", leaseOwner });
    } catch (error) {
      const raced = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
      if (raced?.status !== "PROCESSING" || !raced.leaseExpiresAt || raced.leaseExpiresAt <= new Date()) throw error;
      for (let attempt = 0; attempt < 50; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const latest = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { id: operation.id, organizationId, workspaceId } }));
        if (latest?.status === "COMPLETED") {
          const current = await withTenantContext({ userId, organizationId }, (tx) => tx.videoAsset.findFirst({ where: { organizationId, workspaceId, versionGroupId, checksumSha256, isCurrent: true } }));
          if (current) return { ...current, sizeBytes: Number(current.sizeBytes), reused: true };
        }
        if (latest?.status === "FAILED" || (latest?.status === "PROCESSING" && latest.leaseExpiresAt && latest.leaseExpiresAt <= new Date())) break;
      }
      throw new Error("Another replacement is still being processed. Retry shortly.");
    }
    await assertNoReconciliationLock(userId, organizationId, workspaceId, storageKey, operation.id);
    await storage.ensureStaging(tempPath);
    if (!(await storage.exists(destination))) {
      if (!(await storage.exists(tempPath))) await storage.writeExclusive(tempPath, input.bytes);
      testOptions.afterWrite?.();
      await storage.verify(tempPath, checksumSha256, input.bytes.length);
      await storage.promote(tempPath, destination);
      testOptions.afterRename?.();
    }
    await storage.verify(destination, checksumSha256, input.bytes.length);
    return await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      await tx.$queryRaw`SELECT id FROM video_assets WHERE organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid AND (version_group_id = ${versionGroupId}::uuid OR id = ${original.id}::uuid) FOR UPDATE`;
      const current = await tx.videoAsset.findFirst({ where: { organizationId, workspaceId, isCurrent: true, archivedAt: null, OR: [{ versionGroupId }, { id: original.id }] } });
      if (!current) throw new Error("Current asset version was not found in this workspace.");
      if (current.id !== original.id) {
        if (current.checksumSha256 !== checksumSha256) throw new Error("Another replacement changed this asset. Refresh and try again.");
        const completed = await tx.assetStorageOperation.updateMany({ where: { id: operation.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner, leaseExpiresAt: { gt: new Date() } }, data: { status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
        if (!completed.count) throw new Error("Replacement lease expired before commit.");
        return { ...current, sizeBytes: Number(current.sizeBytes), reused: true };
      }
      await tx.videoAsset.update({ where: { id: current.id }, data: { isCurrent: false, versionGroupId } });
      const next = await tx.videoAsset.create({ data: {
        organizationId, workspaceId, id: randomUUID(), videoProjectId: current.videoProjectId, category: current.category,
        originalName: path.basename(input.originalName).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 180) || current.originalName,
        storageKey, mimeType, sizeBytes: BigInt(input.bytes.length), checksumSha256,
        createdByUserId: userId, description: current.description, tags: current.tags, versionGroupId,
        versionNumber: current.versionNumber + 1, isCurrent: true,
      } });
      testOptions.beforeCommit?.();
      const completed = await tx.assetStorageOperation.updateMany({ where: { id: operation.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner, leaseExpiresAt: { gt: new Date() } }, data: { status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
      if (!completed.count) throw new Error("Replacement lease expired before commit.");
      return { ...next, sizeBytes: Number(next.sizeBytes), reused: false };
    });
  } catch (error) {
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner, error: { code: "DISK_WRITE", summary: "Replacement processing failed." } }).catch(() => undefined);
    throw error;
  }
}

export async function listAssetVersions(userId: string, organizationId: string, workspaceId: string, assetId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const asset = await tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId }, select: { versionGroupId: true } });
    if (!asset) throw new Error("Asset not found in this workspace.");
    return tx.videoAsset.findMany({ where: { organizationId, workspaceId, versionGroupId: asset.versionGroupId }, orderBy: { versionNumber: "desc" }, select: { id: true, versionNumber: true, isCurrent: true, originalName: true, mimeType: true, sizeBytes: true, createdAt: true } });
  });
}

export async function addAssetUsage(userId: string, organizationId: string, workspaceId: string, assetId: string, studio: string, recordId: string) {
  const supportedStudios = ["CONTENT", "CREATIVE", "BROCHURE", "PRESENTATION", "VIDEO", "PROJECT"];
  if (!supportedStudios.includes(studio)) throw new Error("Unsupported studio reference.");
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const asset = await tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId, isCurrent: true }, select: { id: true } });
    if (!asset) throw new Error("Current asset not found in this workspace.");
    return tx.assetUsage.upsert({ where: { organizationId_workspaceId_assetId_studio_recordId: { organizationId, workspaceId, assetId, studio, recordId } }, create: { organizationId, workspaceId, assetId, studio, recordId, createdByUserId: userId }, update: {} });
  });
}

export async function listAssetUsages(userId: string, organizationId: string, workspaceId: string, assetId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    if (!await tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId }, select: { id: true } })) throw new Error("Asset not found in this workspace.");
    return tx.assetUsage.findMany({ where: { organizationId, workspaceId, assetId }, orderBy: { createdAt: "desc" } });
  });
}

export async function removeAssetUsage(userId: string, organizationId: string, workspaceId: string, assetId: string, usageId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const usage = await tx.assetUsage.findFirst({ where: { id: usageId, assetId, organizationId, workspaceId }, select: { id: true, studio: true } });
    if (!usage) throw new Error("Asset usage reference not found in this workspace.");
    if (usage.studio === "VIDEO_VERSION") throw new Error("This asset is retained by a saved video version. Delete the video project to remove that history reference.");
    await tx.assetUsage.delete({ where: { id: usage.id } });
    return { removed: true };
  });
}

export async function deleteVideoAsset(userId: string, organizationId: string, workspaceId: string, assetId: string, testOptions: { storage?: AssetUploadStorageDriver; afterTombstone?: () => void; beforeRemove?: () => void; afterRemove?: () => void; beforeFinalize?: () => void } = {}) {
  const idempotencyKey = `delete:${assetId}`;
  const priorOperation = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.assetStorageOperation.findUnique({ where: { organizationId_workspaceId_idempotencyKey: { organizationId, workspaceId, idempotencyKey } } });
  });
  let asset = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId } });
  });
  if (!asset && !priorOperation) throw new Error("Asset not found in this workspace.");
  let operation = priorOperation;
  if (!operation) {
    operation = await createStorageOperation({
      userId, organizationId, workspaceId, operationType: "DELETION", idempotencyKey,
      assetId, versionGroupId: asset!.versionGroupId ?? asset!.id, sourceStorageKey: asset!.storageKey,
      expectedSha256: asset!.checksumSha256, expectedBytes: Number(asset!.sizeBytes),
    });
  }
  if (operation.status === "COMPLETED") return { deleted: true };
  const storageKey = operation.sourceStorageKey;
  if (!storageKey) throw new Error("The deletion operation is missing its storage reference and needs administrator review.");
  const versionGroupId = operation.versionGroupId ?? asset?.versionGroupId ?? assetId;
  const storage = testOptions.storage ?? localUploadStorage;
  let leaseOwner: string | undefined;
  try {
    if (operation.status === "FAILED") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "FAILED", status: "PENDING" });
    if (operation.status === "PROCESSING" && operation.leaseExpiresAt && operation.leaseExpiresAt > new Date()) throw new Error("This deletion is still being processed. Retry shortly.");
    if (operation.status === "PROCESSING") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "PENDING", leaseOwner: operation.leaseOwner ?? undefined });
    leaseOwner = randomUUID();
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PENDING", status: "PROCESSING", leaseOwner });
    if (asset) {
      await withTenantContext({ userId, organizationId }, async (tx) => {
        await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
        await tx.$queryRaw`SELECT id FROM video_assets WHERE organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid AND (id = ${assetId}::uuid OR version_group_id = ${versionGroupId}::uuid) FOR UPDATE`;
        asset = await tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId } });
        if (!asset) return;
        const usageCount = await tx.assetUsage.count({ where: { organizationId, workspaceId, assetId } });
        if (usageCount) throw new Error("Asset is still referenced by a project or studio. Remove its usage references before deleting it.");
        const otherActiveOperation = await tx.assetStorageOperation.findFirst({ where: { organizationId, workspaceId, id: { not: operation.id }, status: { in: ["PENDING", "PROCESSING"] }, OR: [{ sourceStorageKey: storageKey }, { destinationStorageKey: storageKey }] }, select: { id: true } });
        if (otherActiveOperation) throw new Error("Another active storage operation still needs this file.");
        if (asset.storageKey !== storageKey) throw new Error("Asset storage changed while deletion was starting. Refresh and retry.");
        if (asset.isCurrent) {
          await tx.videoAsset.update({ where: { id: asset.id }, data: { isCurrent: false } });
          const previous = await tx.videoAsset.findFirst({ where: { organizationId, workspaceId, versionGroupId, id: { not: asset.id }, isCurrent: false }, orderBy: { versionNumber: "desc" } });
          if (previous) await tx.videoAsset.update({ where: { id: previous.id }, data: { isCurrent: true } });
        }
        await tx.videoAsset.delete({ where: { id: asset.id } });
      });
      testOptions.afterTombstone?.();
    }
    const stillReferenced = await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      const version = await tx.videoAsset.findFirst({ where: { organizationId, workspaceId, storageKey }, select: { id: true } });
      const otherOperation = await tx.assetStorageOperation.findFirst({ where: { organizationId, workspaceId, id: { not: operation.id }, status: { in: ["PENDING", "PROCESSING"] }, OR: [{ sourceStorageKey: storageKey }, { destinationStorageKey: storageKey }] }, select: { id: true } });
      return Boolean(version || otherOperation);
    });
    if (stillReferenced) throw new Error("Another asset or active operation still references this file.");
    testOptions.beforeRemove?.();
    await storage.remove(filePath(storageKey)).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
    testOptions.afterRemove?.();
    testOptions.beforeFinalize?.();
    await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      const version = await tx.videoAsset.findFirst({ where: { organizationId, workspaceId, storageKey }, select: { id: true } });
      if (version) throw new Error("A committed asset version still references this file.");
      const completed = await tx.assetStorageOperation.updateMany({ where: { id: operation.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner, leaseExpiresAt: { gt: new Date() } }, data: { status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
      if (!completed.count) throw new Error("Deletion lease expired before completion.");
    });
    return { deleted: true };
  } catch (error) {
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner, error: { code: "STORAGE_ERROR", summary: "File deletion could not be completed." } }).catch(() => undefined);
    throw error;
  }
}

export async function archiveVideoAsset(userId: string, organizationId: string, workspaceId: string, assetId: string) {
  const original = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId } });
  });
  if (!original) throw new Error("Asset not found in this workspace.");
  if (original.archivedAt) return { archived: true };
  const versionGroupId = original.versionGroupId ?? original.id;
  const preceding = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { organizationId, workspaceId, versionGroupId, operationType: { in: ["ARCHIVE", "RESTORE"] } }, orderBy: { createdAt: "desc" }, select: { id: true } }));
  const operation = await createStorageOperation({ userId, organizationId, workspaceId, operationType: "ARCHIVE", idempotencyKey: `archive:${versionGroupId}:${preceding?.id ?? "initial"}`, assetId, versionGroupId });
  if (operation.status === "COMPLETED") return { archived: true };
  let leaseOwner: string | undefined;
  try {
    if (operation.status === "FAILED") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "FAILED", status: "PENDING" });
    if (operation.status === "PROCESSING" && operation.leaseExpiresAt && operation.leaseExpiresAt > new Date()) throw new Error("This archive is still being processed. Retry shortly.");
    if (operation.status === "PROCESSING") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "PENDING", leaseOwner: operation.leaseOwner ?? undefined });
    leaseOwner = randomUUID();
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PENDING", status: "PROCESSING", leaseOwner });
    return await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      await tx.$queryRaw`SELECT id FROM video_assets WHERE organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid AND (version_group_id = ${versionGroupId}::uuid OR id = ${assetId}::uuid) FOR UPDATE`;
      const changed = await tx.videoAsset.updateMany({ where: { organizationId, workspaceId, archivedAt: null, OR: [{ versionGroupId }, { id: assetId }] }, data: { archivedAt: new Date(), versionGroupId } });
      if (!changed.count) throw new Error("Asset was already archived or changed. Refresh and retry.");
      const completed = await tx.assetStorageOperation.updateMany({ where: { id: operation.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner, leaseExpiresAt: { gt: new Date() } }, data: { status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
      if (!completed.count) throw new Error("Archive lease expired before commit.");
      return { archived: true };
    });
  } catch (error) {
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner, error: { code: "DATABASE", summary: "Archive state could not be updated." } }).catch(() => undefined);
    throw error;
  }
}

export async function restoreVideoAsset(userId: string, organizationId: string, workspaceId: string, assetId: string) {
  const original = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId } });
  });
  if (!original) throw new Error("Archived asset not found in this workspace.");
  const versionGroupId = original.versionGroupId ?? original.id;
  if (!original.archivedAt) {
    const lastOperation = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { organizationId, workspaceId, versionGroupId, operationType: { in: ["ARCHIVE", "RESTORE"] } }, orderBy: { createdAt: "desc" }, select: { operationType: true } }));
    const current = await withTenantContext({ userId, organizationId }, (tx) => tx.videoAsset.findFirst({ where: { organizationId, workspaceId, versionGroupId, isCurrent: true } }));
    if (lastOperation?.operationType === "RESTORE" && current) return { restored: true, currentAssetId: current.id };
    throw new Error("Archived asset not found in this workspace.");
  }
  const preceding = await withTenantContext({ userId, organizationId }, (tx) => tx.assetStorageOperation.findFirst({ where: { organizationId, workspaceId, versionGroupId, operationType: { in: ["ARCHIVE", "RESTORE"] } }, orderBy: { createdAt: "desc" }, select: { id: true } }));
  const operation = await createStorageOperation({ userId, organizationId, workspaceId, operationType: "RESTORE", idempotencyKey: `restore:${versionGroupId}:${preceding?.id ?? "initial"}`, assetId, versionGroupId });
  if (operation.status === "COMPLETED") {
    const current = await withTenantContext({ userId, organizationId }, (tx) => tx.videoAsset.findFirst({ where: { organizationId, workspaceId, versionGroupId, isCurrent: true } }));
    if (current) return { restored: true, currentAssetId: current.id };
  }
  let leaseOwner: string | undefined;
  try {
    if (operation.status === "FAILED") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "FAILED", status: "PENDING" });
    if (operation.status === "PROCESSING" && operation.leaseExpiresAt && operation.leaseExpiresAt > new Date()) throw new Error("This restore is still being processed. Retry shortly.");
    if (operation.status === "PROCESSING") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "PENDING", leaseOwner: operation.leaseOwner ?? undefined });
    leaseOwner = randomUUID();
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PENDING", status: "PROCESSING", leaseOwner });
    return await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      await tx.$queryRaw`SELECT id FROM video_assets WHERE organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid AND (version_group_id = ${versionGroupId}::uuid OR id = ${assetId}::uuid) FOR UPDATE`;
      const current = await tx.videoAsset.findFirst({ where: { organizationId, workspaceId, isCurrent: true, OR: [{ versionGroupId }, { id: assetId }] } });
      if (!current) throw new Error("This version group has no current version to restore.");
      await tx.videoAsset.updateMany({ where: { organizationId, workspaceId, OR: [{ versionGroupId }, { id: assetId }] }, data: { archivedAt: null, versionGroupId } });
      const completed = await tx.assetStorageOperation.updateMany({ where: { id: operation.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner, leaseExpiresAt: { gt: new Date() } }, data: { status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
      if (!completed.count) throw new Error("Restore lease expired before commit.");
      return { restored: true, currentAssetId: current.id };
    });
  } catch (error) {
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner, error: { code: "DATABASE", summary: "Restore state could not be updated." } }).catch(() => undefined);
    throw error;
  }
}

export type VideoAssetListSort = "created_desc" | "created_asc" | "name_asc" | "name_desc" | "size_desc" | "size_asc";

export async function listVideoAssets(userId: string, organizationId: string, workspaceId: string, projectId?: string, filters: { search?: string; category?: string; tag?: string; sort?: VideoAssetListSort } = {}) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    if (projectId && !await tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId }, select: { id: true } })) throw new Error("Video project not found in this workspace.");
    const sort = filters.sort || "created_desc";
    const orderBy = sort === "created_asc"
      ? { createdAt: "asc" as const }
      : sort === "name_asc" || sort === "name_desc"
        ? { originalName: sort === "name_asc" ? "asc" as const : "desc" as const }
        : sort === "size_asc" || sort === "size_desc"
          ? { sizeBytes: sort === "size_asc" ? "asc" as const : "desc" as const }
          : { createdAt: "desc" as const };
    const assets = await tx.videoAsset.findMany({ where: { organizationId, workspaceId, isCurrent: true, archivedAt: null, ...(projectId ? { videoProjectId: projectId } : {}), ...(filters.category ? { mimeType: { startsWith: filters.category } } : {}), ...(filters.tag ? { tags: { has: filters.tag } } : {}), ...(filters.search ? { originalName: { contains: filters.search.slice(0, 100), mode: "insensitive" } } : {}) }, orderBy, select: { id: true, videoProjectId: true, category: true, originalName: true, mimeType: true, sizeBytes: true, checksumSha256: true, description: true, tags: true, versionGroupId: true, versionNumber: true, createdAt: true } });
    return assets.map((asset) => ({ ...asset, sizeBytes: Number(asset.sizeBytes) }));
  });
}

export async function getVideoAssetContent(userId: string, organizationId: string, workspaceId: string, assetId: string) {
  const asset = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId } });
  });
  if (!asset) throw new Error("Media asset not found in this workspace.");
  const bytes = await readFile(filePath(asset.storageKey));
  if (createHash("sha256").update(bytes).digest("hex") !== asset.checksumSha256) throw new Error("The stored media file failed its integrity check.");
  return { bytes, asset };
}

export async function getVideoAssetMetadata(userId: string, organizationId: string, workspaceId: string, assetId: string) {
  const asset = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoAsset.findFirst({ where: { id: assetId, organizationId, workspaceId } });
  });
  if (!asset) throw new Error("Media asset not found in this workspace.");
  const storagePath = filePath(asset.storageKey);
  const fileStat = await stat(storagePath);
  if (!fileStat.isFile() || fileStat.size !== Number(asset.sizeBytes)) throw new Error("The stored media file failed its size integrity check.");
  if (asset.category === "UPLOAD") {
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(storagePath)) hash.update(chunk as Buffer);
    if (hash.digest("hex") !== asset.checksumSha256) throw new Error("The stored media file failed its checksum integrity check.");
  }
  return { asset, storagePath, size: fileStat.size };
}

export async function deleteVideoAssetFiles(storageKeys: string[]) {
  const results = await Promise.allSettled(storageKeys.map((storageKey) => unlink(filePath(storageKey))));
  return results.some((result) => result.status === "rejected" && (result.reason as NodeJS.ErrnoException)?.code !== "ENOENT");
}

export async function persistVideoExport(userId: string, organizationId: string, workspaceId: string, projectId: string, jobId: string, sourcePath: string) {
  return persistWorkspaceVideoMp4(userId, organizationId, workspaceId, projectId, sourcePath, "video-export.mp4", async (tx, asset) => {
    const job = await tx.videoRenderJob.findFirst({ where: { id: jobId, organizationId, workspaceId, videoProjectId: projectId }, select: { id: true, status: true } });
    if (!job || job.status !== "RUNNING") throw new Error("The active render job is no longer available to save an export.");
    await tx.videoRenderJob.update({ where: { id: jobId }, data: { status: "SUCCEEDED", progress: 100, outputAssetId: asset.id, errorMessage: null, finishedAt: new Date(), nextAttemptAt: null, workerLeaseExpiresAt: null } });
  });
}

/** Persists a provider-generated MP4 for an AI generation job (never invented locally). */
export async function persistAiGenerationExport(userId: string, organizationId: string, workspaceId: string, projectId: string, jobId: string, sourcePath: string) {
  return persistWorkspaceVideoMp4(userId, organizationId, workspaceId, projectId, sourcePath, "ai-generation.mp4", async (tx, asset) => {
    const job = await tx.videoGenerationJob.findFirst({ where: { id: jobId, organizationId, workspaceId, videoProjectId: projectId }, select: { id: true, status: true } });
    if (!job || job.status !== "RUNNING") throw new Error("The active AI generation job is no longer available to save an export.");
    await tx.videoGenerationJob.update({ where: { id: jobId }, data: { status: "SUCCEEDED", progress: 100, outputAssetId: asset.id, errorMessage: null, finishedAt: new Date(), nextAttemptAt: null, workerLeaseExpiresAt: null } });
  });
}

async function persistWorkspaceVideoMp4(
  userId: string,
  organizationId: string,
  workspaceId: string,
  projectId: string,
  sourcePath: string,
  originalName: string,
  afterCreate: (tx: Prisma.TransactionClient, asset: { id: string }) => Promise<void>,
) {
  const sourceStat = await stat(sourcePath);
  if (!sourceStat.isFile() || sourceStat.size < 128 || sourceStat.size > 2 * 1024 * 1024 * 1024) throw new Error("The rendered video is empty or exceeds the 2 GB export limit.");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(sourcePath)) hash.update(chunk as Buffer);
  const checksumSha256 = hash.digest("hex");
  const id = randomUUID();
  const storageKey = `${id}.mp4`;
  const destination = filePath(storageKey);
  await mkdir(mediaRoot(), { recursive: true });
  await copyFile(sourcePath, destination);
  try {
    return await withTenantContext({ userId, organizationId }, async (tx) => {
      await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
      const project = await tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId }, select: { id: true } });
      if (!project) throw new Error("Video project not found in this workspace.");
      const asset = await tx.videoAsset.create({ data: {
        id, organizationId, workspaceId, videoProjectId: projectId, category: "EXPORT", originalName,
        storageKey, mimeType: "video/mp4", sizeBytes: BigInt(sourceStat.size), checksumSha256, createdByUserId: userId,
        versionGroupId: id,
      } });
      await afterCreate(tx, asset);
      return { ...asset, sizeBytes: Number(asset.sizeBytes) };
    });
  } catch (error) {
    await unlink(destination).catch(() => undefined);
    throw error;
  }
}

