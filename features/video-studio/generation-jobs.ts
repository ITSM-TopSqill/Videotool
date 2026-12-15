import "server-only";
import { randomUUID } from "node:crypto";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { discoverVideoGenerationProvider, resolveConfiguredVideoGenerationStatus } from "@/features/ai-video/provider-registry";
import { isApproved } from "@/features/ai-video/adapters/approval";
import type { VideoGenerationMode } from "@/features/ai-video/types";
import { withTenantContext } from "@/lib/tenant-context";
import { estimateGenerationUsageUnits, reserveVideoUsage } from "./usage";
import { assertGenerationJobAllowedForCategory } from "./job-capability-routing";
import { applyConsistencyToPrompt } from "./consistency";
import { emptyReferencePacks, type ProductionReferencePacks } from "./reference-packs";
import { assessOwnedWorkerReadiness, isOwnedVideoAiProviderKind } from "./owned-worker-readiness";
import { clampGenerationDurationSeconds, coerceExportResolutionForProvider } from "./generation-limits";

export { clampGenerationDurationSeconds, coerceExportResolutionForProvider } from "./generation-limits";

const modes = new Set<VideoGenerationMode>([
  "TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "VIDEO_TO_VIDEO", "CLIP_TO_VIDEO",
  "IMAGE_SEQUENCE_TO_VIDEO", "VIDEO_ENHANCEMENT", "LONG_VIDEO_REPURPOSING",
  "PRESENTATION_TO_VIDEO", "PRODUCT_IMAGE_TO_MARKETING_VIDEO",
]);
const resolutions = new Set(["HD", "FULL_HD", "4K"]);
const ratios = new Set(["9:16", "16:9", "1:1", "4:5", "3:2"]);
const providerIds = new Set(["pruna-p-video", "runway-dev", "fal-minimax-h3-turbo", "fal-kling-v3-4k", "owned-wan-worker"]);

export type CreateVideoGenerationJobInput = {
  mode: VideoGenerationMode | string;
  prompt: string;
  sourceAssetIds?: string[];
  aspectRatio: string;
  exportResolution: string;
  durationSeconds: number;
  language?: string;
  /** Optional 0-based storyboard scene index for regeneration tracking (encoded into prompt metadata). */
  sceneIndex?: number | null;
  providerId?: string | null;
};

function normalizeMode(raw: string): VideoGenerationMode | null {
  const upper = raw.trim().replaceAll("-", "_").toUpperCase();
  return modes.has(upper as VideoGenerationMode) ? (upper as VideoGenerationMode) : null;
}

function validateGenerationInput(value: CreateVideoGenerationJobInput) {
  const mode = normalizeMode(String(value.mode ?? ""));
  if (!mode) throw new Error("Choose a supported AI video generation mode.");
  const prompt = typeof value.prompt === "string" ? value.prompt.trim() : "";
  if (!prompt || prompt.length > 4000) throw new Error("A generation prompt between 1 and 4000 characters is required.");
  if (!ratios.has(value.aspectRatio)) throw new Error("Choose a supported aspect ratio for AI generation.");
  if (!resolutions.has(value.exportResolution)) throw new Error("Choose HD, Full HD, or 4K as the generation target.");
  if (!Number.isInteger(value.durationSeconds) || value.durationSeconds < 1 || value.durationSeconds > 1800) {
    throw new Error("Generation duration must be between 1 and 1800 seconds.");
  }
  const sourceAssetIds = Array.isArray(value.sourceAssetIds) ? [...new Set(value.sourceAssetIds.filter(Boolean))] : [];
  if (sourceAssetIds.length > 12) throw new Error("A generation request supports at most 12 source assets.");
  for (const id of sourceAssetIds) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      throw new Error("Source assets must be workspace media library IDs.");
    }
  }
  const sceneIndex = value.sceneIndex === undefined || value.sceneIndex === null
    ? null
    : Number.isInteger(value.sceneIndex) && value.sceneIndex >= 0 && value.sceneIndex <= 49
      ? value.sceneIndex
      : (() => { throw new Error("Scene index for regeneration must be an integer from 0 to 49."); })();
  const providerId = value.providerId === undefined || value.providerId === null || value.providerId === "" ? null : String(value.providerId);
  if (providerId && !providerIds.has(providerId)) throw new Error("Choose a supported video provider.");
  return {
    mode,
    prompt,
    sourceAssetIds,
    aspectRatio: value.aspectRatio,
    exportResolution: value.exportResolution,
    durationSeconds: value.durationSeconds,
    language: (value.language?.trim() || "Indian English").slice(0, 80),
    sceneIndex,
    providerId,
  };
}

export function encodeSceneIndexInPrompt(prompt: string, sceneIndex: number | null) {
  if (sceneIndex === null) return prompt;
  const cleaned = prompt.replace(/\n?\[uas-scene-index:\d+\]\s*$/i, "").trimEnd();
  return `${cleaned}\n\n[uas-scene-index:${sceneIndex}]`;
}

export function parseSceneIndexFromPrompt(prompt: string): number | null {
  const match = /\[uas-scene-index:(\d+)\]\s*$/i.exec(prompt.trim());
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isInteger(value) ? value : null;
}

export async function createVideoGenerationJob(
  userId: string,
  organizationId: string,
  workspaceId: string,
  projectId: string,
  idempotencyKey: string,
  rawInput: CreateVideoGenerationJobInput,
) {
  if (!/^[a-zA-Z0-9._:-]{8,128}$/.test(idempotencyKey)) throw new Error("A valid generation request key is required.");
  const input = validateGenerationInput(rawInput);
  const provider = discoverVideoGenerationProvider(process.env, fetch, input.providerId);
  const providerStatus = resolveConfiguredVideoGenerationStatus(process.env, fetch, input.providerId);

  const created = await withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const project = await tx.videoProject.findFirst({
      where: { id: projectId, organizationId, workspaceId },
      select: { id: true, videoType: true, presenterSettings: true },
    });
    if (!project) throw new Error("Video project not found in this workspace.");
    const existing = await tx.videoGenerationJob.findUnique({
      where: { organizationId_workspaceId_idempotencyKey: { organizationId, workspaceId, idempotencyKey } },
    });
    if (existing) return { job: existing, created: false as const };

    if (input.sourceAssetIds.length) {
      const assets = await tx.videoAsset.findMany({
        where: { id: { in: input.sourceAssetIds }, organizationId, workspaceId, isCurrent: true, archivedAt: null },
        select: { id: true },
      });
      if (assets.length !== input.sourceAssetIds.length) throw new Error("One or more source assets are unavailable in this workspace.");
    }

    const presenterSettings = (project.presenterSettings && typeof project.presenterSettings === "object" && !Array.isArray(project.presenterSettings))
      ? project.presenterSettings as Record<string, unknown>
      : {};
    const productionCategoryId = typeof presenterSettings.productionCategoryId === "string" ? presenterSettings.productionCategoryId : null;
    const packs: ProductionReferencePacks = presenterSettings.referencePacks && typeof presenterSettings.referencePacks === "object"
      ? {
          ...emptyReferencePacks(),
          ...(presenterSettings.referencePacks as Partial<ProductionReferencePacks>),
          likenessConsent: {
            ...emptyReferencePacks().likenessConsent,
            ...((presenterSettings.referencePacks as Partial<ProductionReferencePacks>).likenessConsent || {}),
          },
        }
      : emptyReferencePacks();
    const routing = assertGenerationJobAllowedForCategory({
      productionCategoryId,
      videoType: project.videoType,
      mode: input.mode,
      prompt: input.prompt,
      likenessConsentGranted: Boolean(packs.likenessConsent?.granted),
    });
    if (!routing.allowed) throw new Error(routing.reason);

    const approved = isApproved("VIDEO_AI_PROVIDER_APPROVED");
    const supportsMode = provider?.capabilities.modes.includes(input.mode) ?? false;
    const remappedResolution = coerceExportResolutionForProvider(
      input.exportResolution,
      provider?.capabilities.resolutions,
    );
    const supportsResolution = provider?.capabilities.resolutions.includes(remappedResolution) ?? false;
    const clampedDuration = clampGenerationDurationSeconds(input.durationSeconds, provider?.capabilities.maxDurationSeconds ?? 5);
    const supportsDuration = (provider?.capabilities.maxDurationSeconds ?? 0) >= clampedDuration;
    const ownedReadiness = assessOwnedWorkerReadiness();
    const providerIsOwned = provider?.id === "owned-wan-worker" || (!input.providerId && isOwnedVideoAiProviderKind());
    const ownedReady = !providerIsOwned || ownedReadiness.readyForProductionJobs;
    const ready = Boolean(approved && provider && supportsMode && supportsResolution && supportsDuration && ownedReady);
    const prompt = encodeSceneIndexInPrompt(applyConsistencyToPrompt(input.prompt, packs), input.sceneIndex);

    let waitingMessage: string | null = null;
    if (!ready) {
      if (providerIsOwned && !ownedReadiness.readyForProductionJobs) {
        waitingMessage = `Owned Wan worker not ready for production jobs (${ownedReadiness.missing.join(", ") || "misconfigured"}). No public inference endpoint was used.`;
      } else if (!approved && provider) {
        waitingMessage = `Backend adapter "${provider.label}" is installed (owned GPU/Wan worker or approved bridge — not FFmpeg). Set VIDEO_AI_PROVIDER_APPROVED=true after worker health passes.`;
      } else if (provider) {
        waitingMessage = `Backend adapter "${provider.label}" cannot run this request with mode ${input.mode}, ${remappedResolution}, ${clampedDuration}s.`;
      } else {
        waitingMessage = providerStatus.message;
      }
    }

    const job = await tx.videoGenerationJob.create({
      data: {
        id: randomUUID(),
        organizationId,
        workspaceId,
        videoProjectId: projectId,
        requestedByUserId: userId,
        idempotencyKey,
        providerId: provider?.id ?? input.providerId,
        mode: input.mode,
        prompt,
        sourceAssetIds: input.sourceAssetIds,
        aspectRatio: input.aspectRatio,
        exportResolution: remappedResolution,
        durationSeconds: clampedDuration,
        language: input.language,
        status: ready ? "QUEUED" : "WAITING_FOR_PROVIDER",
        progress: 0,
        errorMessage: waitingMessage,
      },
    });
    return { job, created: true as const };
  });

  if (!created.created) return created.job;

  const usage = await reserveVideoUsage(userId, organizationId, workspaceId, {
    videoProjectId: projectId,
    jobId: created.job.id,
    jobKind: "GENERATION",
    units: estimateGenerationUsageUnits(created.job.durationSeconds),
    unitLabel: "generation-units",
    note: `Reserved for ${input.mode} request; not a payment.`,
  });
  return withTenantContext({ userId, organizationId }, async (tx) =>
    tx.videoGenerationJob.update({ where: { id: created.job.id }, data: { usageEventId: usage.id } }),
  );
}

export async function listVideoGenerationJobs(userId: string, organizationId: string, workspaceId: string, projectId: string) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const project = await tx.videoProject.findFirst({ where: { id: projectId, organizationId, workspaceId }, select: { id: true } });
    if (!project) throw new Error("Video project not found in this workspace.");
    return tx.videoGenerationJob.findMany({ where: { organizationId, workspaceId, videoProjectId: projectId }, orderBy: { createdAt: "desc" } });
  });
}

export async function updateVideoGenerationJobState(
  userId: string,
  organizationId: string,
  workspaceId: string,
  jobId: string,
  action: "retry" | "cancel",
) {
  return withTenantContext({ userId, organizationId }, async (tx) => {
    await assertWorkspaceMember(tx, userId, organizationId, workspaceId);
    const job = await tx.videoGenerationJob.findFirst({ where: { id: jobId, organizationId, workspaceId } });
    if (!job) throw new Error("Generation job not found in this workspace.");
    if (action === "cancel") {
      if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(job.status)) throw new Error("This generation job can no longer be cancelled.");
      const updated = await tx.videoGenerationJob.update({
        where: { id: job.id },
        data: job.status === "RUNNING" ? { cancelRequestedAt: new Date() } : { status: "CANCELLED", finishedAt: new Date() },
      });
      if (job.usageEventId && job.status !== "RUNNING") {
        await tx.videoUsageEvent.updateMany({
          where: { id: job.usageEventId, organizationId, workspaceId, status: "RESERVED" },
          data: { status: "CANCELLED", eventType: "ADJUST", settledAt: new Date(), note: "Generation cancelled before provider execution." },
        });
      }
      return updated;
    }
    if (job.status !== "FAILED" && job.status !== "WAITING_FOR_PROVIDER") {
      throw new Error("Only failed or waiting generation jobs can be retried.");
    }
    const provider = discoverVideoGenerationProvider(process.env, fetch, job.providerId);
    const providerStatus = resolveConfiguredVideoGenerationStatus(process.env, fetch, job.providerId);
    const approved = isApproved("VIDEO_AI_PROVIDER_APPROVED");
    const supportsMode = provider?.capabilities.modes.includes(job.mode as VideoGenerationMode) ?? false;
    const remappedResolution = coerceExportResolutionForProvider(
      job.exportResolution,
      provider?.capabilities.resolutions,
    );
    const supportsResolution = provider?.capabilities.resolutions.includes(remappedResolution) ?? false;
    const clampedDuration = clampGenerationDurationSeconds(job.durationSeconds, provider?.capabilities.maxDurationSeconds ?? 5);
    const supportsDuration = (provider?.capabilities.maxDurationSeconds ?? 0) >= clampedDuration;
    const ownedReadiness = assessOwnedWorkerReadiness();
    const providerIsOwned = provider?.id === "owned-wan-worker" || (!job.providerId && isOwnedVideoAiProviderKind());
    const ownedReady = !providerIsOwned || ownedReadiness.readyForProductionJobs;
    const ready = Boolean(approved && provider && supportsMode && supportsResolution && supportsDuration && ownedReady);
    let waitingMessage: string | null = null;
    if (!ready) {
      if (providerIsOwned && !ownedReadiness.readyForProductionJobs) {
        waitingMessage = `Owned Wan worker not ready for production jobs (${ownedReadiness.missing.join(", ") || "misconfigured"}). No public inference endpoint was used.`;
      } else if (!approved && provider) {
        waitingMessage = `Backend adapter "${provider.label}" is installed. Set VIDEO_AI_PROVIDER_APPROVED=true after worker health passes to queue live generation.`;
      } else if (provider) {
        waitingMessage = `Backend adapter "${provider.label}" cannot run this request with mode ${job.mode}, ${remappedResolution}, ${clampedDuration}s.`;
      } else {
        waitingMessage = providerStatus.message;
      }
    }
    return tx.videoGenerationJob.update({
      where: { id: job.id },
      data: {
        status: ready ? "QUEUED" : "WAITING_FOR_PROVIDER",
        providerId: provider?.id ?? job.providerId,
        exportResolution: remappedResolution,
        durationSeconds: clampedDuration,
        errorMessage: waitingMessage,
        progress: 0,
        cancelRequestedAt: null,
        startedAt: null,
        finishedAt: null,
        nextAttemptAt: null,
        workerLeaseExpiresAt: null,
        outputAssetId: null,
        providerJobId: null,
        requestedByUserId: userId,
      },
    });
  });
}
