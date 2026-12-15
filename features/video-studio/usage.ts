import { randomUUID } from "node:crypto";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { withTenantContext } from "@/lib/tenant-context";

export type VideoUsageJobKind = "RENDER" | "GENERATION" | "SPEECH" | "TRANSCRIPTION";
export type VideoUsageEventType = "RESERVE" | "SETTLE" | "REFUND" | "ADJUST";

/** Estimates conventional render units from duration and resolution (not a bill). */
export function estimateRenderUsageUnits(durationSeconds: number, resolution: string) {
  const base = Math.max(1, Math.ceil(durationSeconds / 10));
  const multiplier = resolution === "4K" ? 4 : resolution === "FULL_HD" ? 2 : 1;
  return base * multiplier;
}

/** Estimates AI generation units from duration (placeholder scale until a provider quote exists). */
export function estimateGenerationUsageUnits(durationSeconds: number) {
  return Math.max(1, Math.ceil(durationSeconds) * 5);
}

export async function reserveVideoUsage(
  userId: string,
  organizationId: string,
  workspaceId: string,
  input: {
    videoProjectId?: string | null;
    jobId?: string | null;
    jobKind: VideoUsageJobKind;
    units: number;
    unitLabel: string;
    note?: string;
  },
) {
  if (!Number.isInteger(input.units) || input.units < 0 || input.units > 1_000_000) {
    throw new Error("Usage units must be an integer between 0 and 1,000,000.");
  }
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoUsageEvent.create({
      data: {
        id: randomUUID(),
        organizationId,
        workspaceId,
        videoProjectId: input.videoProjectId ?? null,
        jobId: input.jobId ?? null,
        jobKind: input.jobKind,
        eventType: "RESERVE",
        units: input.units,
        unitLabel: input.unitLabel.slice(0, 80),
        status: "RESERVED",
        note: (input.note ?? "").slice(0, 1000),
        createdByUserId: userId,
      },
    });
  });
}

export async function settleVideoUsage(
  userId: string,
  organizationId: string,
  workspaceId: string,
  usageEventId: string,
  outcome: "SETTLED" | "REFUNDED" | "CANCELLED",
  note?: string,
) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const existing = await tx.videoUsageEvent.findFirst({ where: { id: usageEventId, organizationId, workspaceId } });
    if (!existing) throw new Error("Usage event not found in this workspace.");
    if (existing.status !== "RESERVED") throw new Error("Only reserved usage events can be settled or refunded.");
    return tx.videoUsageEvent.update({
      where: { id: existing.id },
      data: {
        status: outcome,
        eventType: outcome === "SETTLED" ? "SETTLE" : outcome === "REFUNDED" ? "REFUND" : "ADJUST",
        note: note !== undefined ? note.slice(0, 1000) : existing.note,
        settledAt: new Date(),
      },
    });
  });
}

/** Settles the newest reserved usage row for a job without requiring the caller to know the event id. */
export async function settleVideoUsageForJob(
  userId: string,
  organizationId: string,
  workspaceId: string,
  jobId: string,
  outcome: "SETTLED" | "REFUNDED" | "CANCELLED",
  note?: string,
) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const existing = await tx.videoUsageEvent.findFirst({
      where: { organizationId, workspaceId, jobId, status: "RESERVED" },
      orderBy: { createdAt: "desc" },
    });
    if (!existing) return null;
    return tx.videoUsageEvent.update({
      where: { id: existing.id },
      data: {
        status: outcome,
        eventType: outcome === "SETTLED" ? "SETTLE" : outcome === "REFUNDED" ? "REFUND" : "ADJUST",
        note: note !== undefined ? note.slice(0, 1000) : existing.note,
        settledAt: new Date(),
      },
    });
  });
}

export async function listVideoUsageEvents(userId: string, organizationId: string, workspaceId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    return tx.videoUsageEvent.findMany({
      where: { organizationId, workspaceId },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
  });
}

export function summarizeVideoUsage(events: Array<{ units: number; status: string; jobKind: string }>) {
  return events.reduce(
    (summary, event) => {
      if (event.status === "RESERVED") summary.reserved += event.units;
      if (event.status === "SETTLED") summary.settled += event.units;
      if (event.status === "REFUNDED") summary.refunded += event.units;
      if (event.status === "SETTLED") {
        summary.byKind[event.jobKind] = (summary.byKind[event.jobKind] ?? 0) + event.units;
      }
      return summary;
    },
    { reserved: 0, settled: 0, refunded: 0, byKind: {} as Record<string, number> },
  );
}
