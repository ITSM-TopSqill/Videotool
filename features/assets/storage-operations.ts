import { randomUUID } from "node:crypto";
import type { AssetStorageOperationStatus, AssetStorageOperationType, Prisma } from "@/src/generated/prisma/client";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { withTenantContext } from "@/lib/tenant-context";

const leaseSeconds = 300;
const publicSelect = {
  id: true, operationType: true, status: true, assetId: true, attemptCount: true, maxAttempts: true,
  nextAttemptAt: true, safeErrorCode: true, safeErrorSummary: true, createdAt: true, updatedAt: true,
  startedAt: true, finishedAt: true,
} satisfies Prisma.AssetStorageOperationSelect;

async function requireWorkspaceAdmin(tx: Prisma.TransactionClient, userId: string, organizationId: string, workspaceId: string) {
  await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
  const membership = await tx.membership.findUnique({ where: { organizationId_userId: { organizationId, userId } }, select: { role: true } });
  if (!membership || !["OWNER", "ADMIN"].includes(membership.role)) throw new Error("Only organization owners and admins can manage storage operations.");
}

function safeError(code: string, summary: string) {
  const safeCode = code.replace(/[^A-Z0-9_]/gi, "").slice(0, 48) || "STORAGE_ERROR";
  const summaries: Record<string, string> = { DISK_WRITE: "The file could not be saved to storage.", DATABASE: "The storage record could not be updated.", CHECKSUM: "The stored file did not pass integrity verification.", STORAGE_ERROR: "The storage operation could not be completed." };
  void summary;
  return { code: summaries[safeCode] ? safeCode : "STORAGE_ERROR", summary: summaries[safeCode] ?? summaries.STORAGE_ERROR! };
}

export async function createStorageOperation(input: {
  userId: string; organizationId: string; workspaceId: string; operationType: AssetStorageOperationType;
  idempotencyKey: string; assetId?: string; versionGroupId?: string; sourceStorageKey?: string; destinationStorageKey?: string;
  expectedSha256?: string; expectedBytes?: number; metadata?: Prisma.InputJsonValue;
}) {
  if (!input.idempotencyKey.trim() || input.idempotencyKey.length > 160) throw new Error("A valid operation idempotency key is required.");
  if (input.expectedBytes !== undefined && (!Number.isSafeInteger(input.expectedBytes) || input.expectedBytes < 0)) throw new Error("Invalid expected file size.");
  return withTenantContext({ userId: input.userId, organizationId: input.organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, input.userId, input.organizationId, input.workspaceId);
    const data = {
      organizationId: input.organizationId, workspaceId: input.workspaceId, operationType: input.operationType,
      idempotencyKey: input.idempotencyKey, assetId: input.assetId, versionGroupId: input.versionGroupId,
      sourceStorageKey: input.sourceStorageKey, destinationStorageKey: input.destinationStorageKey,
      expectedSha256: input.expectedSha256, expectedBytes: input.expectedBytes === undefined ? undefined : BigInt(input.expectedBytes),
      metadata: input.metadata, createdByUserId: input.userId,
    };
    await tx.assetStorageOperation.createMany({ data: [{ id: randomUUID(), ...data }], skipDuplicates: true });
    const existing = await tx.assetStorageOperation.findUnique({ where: { organizationId_workspaceId_idempotencyKey: { organizationId: input.organizationId, workspaceId: input.workspaceId, idempotencyKey: input.idempotencyKey } } });
    const uploadReplay = existing?.operationType === "UPLOAD" && existing.expectedSha256 === (input.expectedSha256 ?? null);
    if (!existing || existing.operationType !== input.operationType || (!uploadReplay && (existing.assetId !== (input.assetId ?? null) || existing.versionGroupId !== (input.versionGroupId ?? null))) || existing.expectedSha256 !== (input.expectedSha256 ?? null)) throw new Error("Idempotency key was already used for a different storage operation.");
    return existing;
  });
}

export async function transitionStorageOperation(input: {
  userId: string; organizationId: string; workspaceId: string; operationId: string; expectedStatus: AssetStorageOperationStatus;
  status: AssetStorageOperationStatus; leaseOwner?: string; retryDelaySeconds?: number; error?: { code: string; summary: string };
}) {
  const allowed: Record<AssetStorageOperationStatus, AssetStorageOperationStatus[]> = {
    PENDING: ["PROCESSING", "FAILED"], PROCESSING: ["COMPLETED", "FAILED", "PENDING"], COMPLETED: [], FAILED: ["PENDING"],
  };
  if (!allowed[input.expectedStatus].includes(input.status)) throw new Error("Invalid storage operation state transition.");
  return withTenantContext({ userId: input.userId, organizationId: input.organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, input.userId, input.organizationId, input.workspaceId);
    const operation = await tx.assetStorageOperation.findFirst({ where: { id: input.operationId, organizationId: input.organizationId, workspaceId: input.workspaceId }, select: { createdByUserId: true } });
    const membership = await tx.membership.findUnique({ where: { organizationId_userId: { organizationId: input.organizationId, userId: input.userId } }, select: { role: true } });
    if (!operation || (operation.createdByUserId !== input.userId && !["OWNER", "ADMIN"].includes(membership?.role ?? "MEMBER"))) throw new Error("You cannot update this storage operation.");
    const now = new Date();
    const error = input.error ? safeError(input.error.code, input.error.summary) : null;
    const result = await tx.assetStorageOperation.updateMany({
      where: { id: input.operationId, organizationId: input.organizationId, workspaceId: input.workspaceId, status: input.expectedStatus,
        ...(input.status === "PROCESSING" ? { attemptCount: { lt: 5 } } : {}),
        ...(input.expectedStatus === "PROCESSING" ? { leaseOwner: input.leaseOwner, leaseExpiresAt: input.status === "PENDING" ? { lte: now } : { gt: now } } : {}),
        ...(input.expectedStatus === "FAILED" ? { attemptCount: { lt: 5 } } : {}),
      },
      data: { status: input.status, ...(input.status === "PROCESSING" ? { leaseOwner: input.leaseOwner, leaseExpiresAt: new Date(now.getTime() + leaseSeconds * 1000), startedAt: now, attemptCount: { increment: 1 } } : { leaseOwner: null, leaseExpiresAt: null }),
        ...(input.status === "PENDING" ? { nextAttemptAt: new Date(now.getTime() + Math.max(0, input.retryDelaySeconds ?? 0) * 1000), safeErrorCode: null, safeErrorSummary: null } : {}),
        ...(input.status === "FAILED" ? { nextAttemptAt: null, safeErrorCode: error?.code ?? "OPERATION_FAILED", safeErrorSummary: error?.summary ?? "Storage operation failed." } : {}),
        ...(input.status === "COMPLETED" ? { finishedAt: now, nextAttemptAt: null, safeErrorCode: null, safeErrorSummary: null } : {}),
      },
    });
    if (!result.count) throw new Error("Storage operation changed or its lease expired. Refresh and retry.");
    return tx.assetStorageOperation.findFirstOrThrow({ where: { id: input.operationId, organizationId: input.organizationId, workspaceId: input.workspaceId }, select: publicSelect });
  });
}

export async function claimStorageOperations(userId: string, organizationId: string, workspaceId: string, workerId: string, limit = 1) {
  if (!workerId || workerId.length > 120) throw new Error("A valid worker identifier is required.");
  const boundedLimit = Math.max(1, Math.min(10, Math.floor(limit)));
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await requireWorkspaceAdmin(tx, userId, organizationId, workspaceId);
    const now = new Date();
    await tx.$executeRaw`
      UPDATE asset_storage_operations SET status = 'FAILED', lease_owner = NULL, lease_expires_at = NULL,
        next_attempt_at = NULL, safe_error_code = 'ATTEMPTS_EXHAUSTED',
        safe_error_summary = 'Storage operation reached its retry limit.', finished_at = ${now}, updated_at = ${now}
      WHERE organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid
        AND attempt_count >= max_attempts
        AND ((status = 'PENDING' AND (next_attempt_at IS NULL OR next_attempt_at <= ${now}))
          OR (status = 'PROCESSING' AND lease_expires_at <= ${now}))
    `;
      const rows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM asset_storage_operations
        WHERE organization_id = ${organizationId}::uuid AND workspace_id = ${workspaceId}::uuid
          AND attempt_count < max_attempts
          AND ((status = 'PENDING' AND (next_attempt_at IS NULL OR next_attempt_at <= ${now}))
            OR (status = 'PROCESSING' AND lease_expires_at <= ${now}))
        ORDER BY created_at
        FOR UPDATE SKIP LOCKED
        LIMIT ${boundedLimit}
      `;
      const ids = rows.map((row) => row.id);
      if (!ids.length) return [];
      await tx.assetStorageOperation.updateMany({ where: { id: { in: ids }, organizationId, workspaceId }, data: {
        status: "PROCESSING", leaseOwner: workerId, leaseExpiresAt: new Date(now.getTime() + leaseSeconds * 1000),
        attemptCount: { increment: 1 }, startedAt: now, updatedAt: now,
      } });
      return tx.assetStorageOperation.findMany({ where: { id: { in: ids }, organizationId, workspaceId }, select: { ...publicSelect, leaseOwner: true, leaseExpiresAt: true } });
  });
}

export async function listStorageOperations(userId: string, organizationId: string, workspaceId: string, status?: AssetStorageOperationStatus) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await requireWorkspaceAdmin(tx, userId, organizationId, workspaceId);
    return tx.assetStorageOperation.findMany({ where: { organizationId, workspaceId, ...(status ? { status } : { status: { in: ["PENDING", "PROCESSING", "FAILED"] } }) }, orderBy: { createdAt: "desc" }, select: publicSelect });
  });
}

export async function retryStorageOperation(userId: string, organizationId: string, workspaceId: string, operationId: string) {
  return transitionStorageOperation({ userId, organizationId, workspaceId, operationId, expectedStatus: "FAILED", status: "PENDING", retryDelaySeconds: 0 });
}

export const newStorageOperationKey = () => randomUUID();
