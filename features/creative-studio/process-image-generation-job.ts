import { getWorkspaceAssetContent, saveWorkspaceAsset } from "@/features/assets/workspace-assets";
import { generateComfyImage, resolveImageProviderStatus } from "@/features/ai-image/providers";
import { getCreativeImageGenerationInputs, updateCreativeImageGenerationJob, renewCreativeImageGenerationLease } from "@/features/creative-studio/service";
import { deterministicGenerationSeed } from "@/features/creative-studio/generation-seed";
import type { ClaimedImageGenerationJob } from "@/lib/image-generation-queue";

function safeFailure(message: string) {
  if (message.includes("selected source image") || message.includes("source image is no longer")) return message;
  if (message.includes("workflow") || message.includes("provider") || message.includes("generation is unavailable")) return message;
  return "The local image generation attempt failed. Check provider availability and retry.";
}

export async function processImageGenerationJob(claim: { job: ClaimedImageGenerationJob; leaseToken: string }) {
  const { job, leaseToken } = claim;
  let progressWrites = Promise.resolve();
  let lastProgress = -1;
  let inputs: Awaited<ReturnType<typeof getCreativeImageGenerationInputs>>;
  let source: Awaited<ReturnType<typeof getWorkspaceAssetContent>> | null;
  try {
    const provider = await resolveImageProviderStatus();
    if (!provider.available) {
      await updateCreativeImageGenerationJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, leaseToken, { status: "FAILED", errorSummary: provider.message });
      return;
    }
    inputs = await getCreativeImageGenerationInputs(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, leaseToken);
    source = inputs.sourceAsset ? await getWorkspaceAssetContent(job.requested_by_user_id, job.organization_id, job.workspace_id, inputs.sourceAsset.id) : null;
  } catch (error) {
    const summary = safeFailure(error instanceof Error ? error.message : "Unknown local provider error.");
    await updateCreativeImageGenerationJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, leaseToken, { status: "FAILED", errorSummary: summary }).catch(() => undefined);
    return;
  }
  const completed = inputs.job.completedCount;
  const emitProgress = (percent: number) => {
    const normalized = Math.max(0, Math.min(99, Math.floor((completed + percent / 100) / inputs.job.variationCount * 100)));
    if (normalized <= lastProgress) return;
    lastProgress = normalized;
    progressWrites = progressWrites.then(() => updateCreativeImageGenerationJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, leaseToken, { progress: normalized })).then(() => undefined);
  };
  const heartbeat = setInterval(() => {
    void renewCreativeImageGenerationLease(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, leaseToken).catch(() => undefined);
    emitProgress(lastProgress < 0 ? 0 : lastProgress);
  }, 20_000);
  heartbeat.unref();
  try {
    emitProgress(1);
    for (let index = completed; index < inputs.job.variationCount; index += 1) {
      const seed = deterministicGenerationSeed(job.id, index);
      const generated = await generateComfyImage({
        prompt: inputs.job.prompt,
        width: inputs.job.width,
        height: inputs.job.height,
        seed,
        ...(source && inputs.sourceAsset ? { source: { bytes: source.bytes, mimeType: inputs.sourceAsset.mimeType, filename: inputs.sourceAsset.originalName } } : {}),
        onProgress: emitProgress,
      });
      await progressWrites;
      const asset = await saveWorkspaceAsset(job.requested_by_user_id, job.organization_id, job.workspace_id, {
        bytes: generated.bytes,
        originalName: `${inputs.job.creativeDesignId}-image-${generated.seed}.png`,
        description: `AI-generated with local ComfyUI for ${inputs.design.title}`,
        tags: ["creative-generated", "provider-local-comfyui", `generation-job-${job.id}`],
      });
      await updateCreativeImageGenerationJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, leaseToken, { outputAssetId: asset.id });
    }
    console.info(`[image-worker] job ${job.id} completed`);
  } catch (error) {
    const summary = safeFailure(error instanceof Error ? error.message : "Unknown local provider error.");
    await updateCreativeImageGenerationJob(job.requested_by_user_id, job.organization_id, job.workspace_id, job.id, leaseToken, { status: "FAILED", errorSummary: summary }).catch(() => undefined);
    console.error(`[image-worker] job ${job.id} failed: ${summary}`);
  } finally {
    clearInterval(heartbeat);
    await progressWrites.catch(() => undefined);
  }
}
