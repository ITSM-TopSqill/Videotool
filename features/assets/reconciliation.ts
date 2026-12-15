import { randomUUID } from "node:crypto";
import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@/src/generated/prisma/client";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { resolveVideoAssetFilePath, resolveVideoAssetStagingPath } from "@/features/video-studio/media-assets";
import { createStorageOperation, transitionStorageOperation } from "@/features/assets/storage-operations";
import { withTenantContext } from "@/lib/tenant-context";

const defaultGraceHours = 24;
const maxCandidatesPerRun = 100;

type Candidate =
  | { kind: "FILE"; storageKey: string; bytes: number; modifiedAt: Date }
  | { kind: "STAGING"; operationId: string; storageKey: string | null; bytes: number; modifiedAt: Date };

function mediaRoot() {
  return path.resolve(process.env.LOCAL_MEDIA_ROOT?.trim() || path.join(process.cwd(), ".local-media"));
}

async function requireWorkspaceAdmin(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const membership = await tx.membership.findUnique({ where: { organizationId_userId: { organizationId, userId } }, select: { role: true } });
    if (!membership || !["OWNER", "ADMIN"].includes(membership.role)) throw new Error("Only organization owners and admins can reconcile workspace storage.");
  });
}

async function workspaceCandidates(userId: string, organizationId: string, workspaceId: string, cutoff: Date): Promise<Candidate[]> {
  const snapshot = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const [assets, operations] = await Promise.all([
      tx.videoAsset.findMany({ where: { organizationId, workspaceId }, select: { storageKey: true } }),
      tx.assetStorageOperation.findMany({ where: { organizationId, workspaceId }, select: { id: true, operationType: true, status: true, sourceStorageKey: true, destinationStorageKey: true, expectedBytes: true, metadata: true, createdAt: true, updatedAt: true, leaseExpiresAt: true } }),
    ]);
    return { assets, operations };
  });
  const keys = new Set(snapshot.operations.filter((op) => op.status === "FAILED" || op.status === "COMPLETED").flatMap((op) => [op.sourceStorageKey, op.destinationStorageKey]).filter((key): key is string => !!key));
  const candidates: Candidate[] = [];
  for (const storageKey of keys) {
    if (candidates.length >= maxCandidatesPerRun) break;
    if (snapshot.assets.some((asset) => asset.storageKey === storageKey)) continue;
    try {
      const info = await stat(resolveVideoAssetFilePath(storageKey));
      if (info.isFile() && info.mtime <= cutoff) candidates.push({ kind: "FILE", storageKey, bytes: info.size, modifiedAt: info.mtime });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }

  const operationById = new Map(snapshot.operations.map((op) => [op.id, op]));
  const stagingPath = path.join(mediaRoot(), ".staging");
  let stageEntries: Array<{ name: string; isFile(): boolean }> = [];
  try { stageEntries = await readdir(stagingPath, { withFileTypes: true }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  for (const entry of stageEntries) {
    if (candidates.length >= maxCandidatesPerRun) break;
    const match = /^([0-9a-f-]{36})\.part$/i.exec(entry.name);
    if (!entry.isFile() || !match) continue;
    const operation = operationById.get(match[1]!);
    if (!operation || (operation.status !== "FAILED" && operation.status !== "COMPLETED")) continue;
    const fullPath = resolveVideoAssetStagingPath(operation.id);
    const info = await stat(fullPath);
    if (info.isFile() && info.mtime <= cutoff) candidates.push({ kind: "STAGING", operationId: operation.id, storageKey: operation.destinationStorageKey, bytes: info.size, modifiedAt: info.mtime });
  }
  for (const cleanup of snapshot.operations) {
    if (candidates.length >= maxCandidatesPerRun || cleanup.operationType !== "RECONCILIATION" || cleanup.status === "COMPLETED") continue;
    if (cleanup.status === "PROCESSING" && cleanup.leaseExpiresAt && cleanup.leaseExpiresAt > new Date()) continue;
    const metadata = cleanup.metadata && typeof cleanup.metadata === "object" && !Array.isArray(cleanup.metadata) ? cleanup.metadata as Record<string, unknown> : {};
    if (metadata.targetKind === "FILE" && cleanup.sourceStorageKey) {
      const alreadyListed = candidates.some((candidate) => candidate.kind === "FILE" && candidate.storageKey === cleanup.sourceStorageKey);
      if (alreadyListed) continue;
      let info: Awaited<ReturnType<typeof stat>> | null = null;
      try { info = await stat(resolveVideoAssetFilePath(cleanup.sourceStorageKey)); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
      if (!info || info.mtime <= cutoff) candidates.push({ kind: "FILE", storageKey: cleanup.sourceStorageKey, bytes: info?.size ?? Number(cleanup.expectedBytes ?? 0), modifiedAt: info?.mtime ?? cleanup.updatedAt });
    } else if (metadata.targetKind === "STAGING" && typeof metadata.stagingOperationId === "string") {
      const stagingOperationId = metadata.stagingOperationId;
      const alreadyListed = candidates.some((candidate) => candidate.kind === "STAGING" && candidate.operationId === stagingOperationId);
      if (alreadyListed) continue;
      let info: Awaited<ReturnType<typeof stat>> | null = null;
      try { info = await stat(resolveVideoAssetStagingPath(stagingOperationId)); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
      if (!info || info.mtime <= cutoff) candidates.push({ kind: "STAGING", operationId: stagingOperationId, storageKey: cleanup.sourceStorageKey, bytes: info?.size ?? Number(cleanup.expectedBytes ?? 0), modifiedAt: info?.mtime ?? cleanup.updatedAt });
    }
  }
  return candidates;
}

async function stillProtected(userId: string, organizationId: string, workspaceId: string, cleanupId: string, target: Candidate, uploadOperationId?: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const key = target.storageKey;
    if (key) {
      const asset = await tx.videoAsset.findFirst({ where: { organizationId, workspaceId, storageKey: key }, select: { id: true } });
      const active = await tx.assetStorageOperation.findFirst({ where: { organizationId, workspaceId, id: { not: cleanupId }, status: { in: ["PENDING", "PROCESSING"] }, OR: [{ sourceStorageKey: key }, { destinationStorageKey: key }] }, select: { id: true } });
      if (asset || active) return true;
    }
    if (uploadOperationId) {
      await tx.$queryRaw`SELECT id FROM asset_storage_operations WHERE id = ${uploadOperationId}::uuid AND organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid FOR UPDATE`;
      const uploadOperation = await tx.assetStorageOperation.findFirst({ where: { id: uploadOperationId, organizationId, workspaceId }, select: { status: true } });
      if (uploadOperation && ["PENDING", "PROCESSING"].includes(uploadOperation.status)) return true;
    }
    return false;
  });
}

export async function reconcileWorkspaceAssetStorage(userId: string, organizationId: string, workspaceId: string, options: { dryRun?: boolean; gracePeriodHours?: number; afterUnlink?: () => void } = {}) {
  const dryRun = options.dryRun ?? true;
  const gracePeriodHours = options.gracePeriodHours ?? defaultGraceHours;
  if (!Number.isInteger(gracePeriodHours) || gracePeriodHours < defaultGraceHours || gracePeriodHours > 24 * 30) throw new Error("The storage cleanup grace period must be between 24 hours and 30 days.");
  await requireWorkspaceAdmin(userId, organizationId, workspaceId);
  const operation = await createStorageOperation({
    userId, organizationId, workspaceId, operationType: "RECONCILIATION", idempotencyKey: `reconcile-run:${randomUUID()}`,
    metadata: { dryRun, gracePeriodHours } as Prisma.InputJsonValue,
  });
  if (operation.status === "FAILED") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "FAILED", status: "PENDING" });
  if (operation.status === "PROCESSING" && operation.leaseExpiresAt && operation.leaseExpiresAt > new Date()) throw new Error("This reconciliation is already running.");
  if (operation.status === "PROCESSING") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "PENDING", leaseOwner: operation.leaseOwner ?? undefined });
  const leaseOwner = randomUUID();
  await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PENDING", status: "PROCESSING", leaseOwner });
  const cutoff = new Date(Date.now() - gracePeriodHours * 60 * 60 * 1000);
  let removed = 0;
  let skipped = 0;
  let failed = 0;
  const results: Array<{ kind: Candidate["kind"]; result: "would-remove" | "removed" | "skipped" | "failed" }> = [];
  try {
    const candidates = await workspaceCandidates(userId, organizationId, workspaceId, cutoff);
    for (const candidate of candidates) {
      if (dryRun) { results.push({ kind: candidate.kind, result: "would-remove" }); continue; }
      const targetKey = candidate.kind === "FILE" ? candidate.storageKey : `stage:${candidate.operationId}`;
      const child = await createStorageOperation({
        userId, organizationId, workspaceId, operationType: "RECONCILIATION", idempotencyKey: `reconcile-item:${targetKey}`,
        sourceStorageKey: candidate.storageKey ?? undefined, expectedBytes: candidate.bytes,
        metadata: { targetKind: candidate.kind, stagingOperationId: candidate.kind === "STAGING" ? candidate.operationId : null } as Prisma.InputJsonValue,
      });
      if (child.status === "COMPLETED") { results.push({ kind: candidate.kind, result: "skipped" }); skipped++; continue; }
      let itemLease: string | undefined;
      try {
        if (child.status === "FAILED") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: child.id, expectedStatus: "FAILED", status: "PENDING" });
        if (child.status === "PROCESSING" && child.leaseExpiresAt && child.leaseExpiresAt > new Date()) { results.push({ kind: candidate.kind, result: "skipped" }); skipped++; continue; }
        if (child.status === "PROCESSING") await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: child.id, expectedStatus: "PROCESSING", status: "PENDING", leaseOwner: child.leaseOwner ?? undefined });
        itemLease = randomUUID();
        await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: child.id, expectedStatus: "PENDING", status: "PROCESSING", leaseOwner: itemLease });
        const protectedNow = await stillProtected(userId, organizationId, workspaceId, child.id, candidate, candidate.kind === "STAGING" ? candidate.operationId : undefined);
        const fullPath = candidate.kind === "FILE" ? resolveVideoAssetFilePath(candidate.storageKey) : resolveVideoAssetStagingPath(candidate.operationId);
        const info = await stat(fullPath).catch((error: NodeJS.ErrnoException) => error.code === "ENOENT" ? null : Promise.reject(error));
        if (protectedNow || (info && (!info.isFile() || info.mtime > cutoff))) {
          await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: child.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner: itemLease, error: { code: "STORAGE_ERROR", summary: "Cleanup was skipped because the file is protected or no longer eligible." } });
          results.push({ kind: candidate.kind, result: "skipped" }); skipped++; continue;
        }
        if (info) await unlink(fullPath).catch((error: NodeJS.ErrnoException) => { if (error.code !== "ENOENT") throw error; });
        options.afterUnlink?.();
        await withTenantContext({ userId, organizationId }, async (tx) => {
          await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
          const completed = await tx.assetStorageOperation.updateMany({ where: { id: child.id, organizationId, workspaceId, status: "PROCESSING", leaseOwner: itemLease, leaseExpiresAt: { gt: new Date() } }, data: { status: "COMPLETED", finishedAt: new Date(), leaseOwner: null, leaseExpiresAt: null } });
          if (!completed.count) throw new Error("Cleanup lease expired before completion.");
        });
        results.push({ kind: candidate.kind, result: "removed" }); removed++;
      } catch {
        await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: child.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner: itemLease, error: { code: "STORAGE_ERROR", summary: "A cleanup item could not be completed." } }).catch(() => undefined);
        results.push({ kind: candidate.kind, result: "failed" }); failed++;
      }
    }
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "COMPLETED", leaseOwner });
    return { reconciliationId: operation.id, dryRun, gracePeriodHours, candidates: candidates.length, removed, skipped, failed, results };
  } catch (error) {
    await transitionStorageOperation({ userId, organizationId, workspaceId, operationId: operation.id, expectedStatus: "PROCESSING", status: "FAILED", leaseOwner, error: { code: "STORAGE_ERROR", summary: "Workspace storage reconciliation could not be completed." } }).catch(() => undefined);
    throw error;
  }
}
