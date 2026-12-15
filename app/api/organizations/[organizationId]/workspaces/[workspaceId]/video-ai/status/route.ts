import { resolveConfiguredVideoGenerationStatus, describeVideoAdapterCatalog } from "@/features/ai-video/provider-registry";
import { listIndependentVideoModelCatalog, preferredIndependentBackbones } from "@/features/ai-video/model-catalog";
import { buildVideoEngineCapabilityRegistry } from "@/features/ai-video/capability-registry";
import { resolveSpeechCapabilityStatus } from "@/features/ai-speech/registry";
import { resolveAsrCapabilityStatus } from "@/features/ai-asr/registry";
import { resolveDiarizationStatus } from "@/features/ai-asr/diarization";
import { resolvePresenterCapabilityStatus } from "@/features/ai-presenter/registry";
import { researchProviderStatus } from "@/features/ai-media/status";
import { describeVideoEnhancementPaths } from "@/features/video-studio/video-enhancement";
import { describeModeCompletionDimensions, getVideoModeCompletionMatrix, summarizeModeCompletionGaps } from "@/features/video-studio/mode-completion";
import { productionCategoryStatusSummary } from "@/features/video-studio/production-categories";
import { describeProductionPlannerCatalog } from "@/features/video-studio/production-planner";
import { describeGpuInfrastructurePlan } from "@/infra/gpu/registry";
import { resolveOwnedInferenceWorkerStatus } from "@/infra/gpu/owned-inference-worker";
import { assessOwnedWorkerReadiness } from "@/features/video-studio/owned-worker-readiness";
import { assertWorkspaceMember } from "@/features/content-drafts/service";
import { apiError, getRequestUser } from "@/lib/api-auth";
import { withTenantContext } from "@/lib/tenant-context";

export async function GET(request: Request, { params }: { params: Promise<{ organizationId: string; workspaceId: string }> }) {
  const user = await getRequestUser(request);
  if (!user) return Response.json({ error: "Sign in to check AI video capabilities." }, { status: 401 });
  try {
    const { organizationId, workspaceId } = await params;
    await withTenantContext({ userId: user.id, organizationId }, (tx) => assertWorkspaceMember(tx, user.id, organizationId, workspaceId));
    const [speech, asr, engineRegistry] = await Promise.all([
      resolveSpeechCapabilityStatus(),
      resolveAsrCapabilityStatus(),
      buildVideoEngineCapabilityRegistry(),
    ]);
    const modeCompletion = getVideoModeCompletionMatrix();
    return Response.json({
      videoGeneration: resolveConfiguredVideoGenerationStatus(),
      speech,
      transcription: asr,
      diarization: resolveDiarizationStatus(),
      presenter: resolvePresenterCapabilityStatus(),
      stageApprovals: {
        stages3to5UserApproved: true,
        videoAiProviderApproved: process.env.VIDEO_AI_PROVIDER_APPROVED === "true",
        speechProviderApproved: process.env.SPEECH_PROVIDER_APPROVED === "true",
        asrProviderApproved: process.env.ASR_PROVIDER_APPROVED === "true",
        presenterProviderApproved: process.env.PRESENTER_PROVIDER_APPROVED === "true",
        a40SecureStockNote: "Live A40 Secure stock must be re-checked before GPU create; last session read was Out.",
        lifetimeSpendCapUsd: 25,
      },
      research: researchProviderStatus(),
      highlightDiscovery: {
        configured: asr.configured,
        message: asr.configured
          ? "Automatic highlights can run after approved ASR produces timed cues. Scoring is heuristic until an embedding model is approved."
          : "Automatic highlight discovery requires an approved ASR provider. Manual reel ranges remain available. AI long-video understanding remains an open requirement.",
      },
      enhancement: describeVideoEnhancementPaths(),
      adapterCatalog: describeVideoAdapterCatalog(),
      independentModelCatalog: listIndependentVideoModelCatalog(),
      preferredIndependentBackbones: preferredIndependentBackbones(),
      engineCapabilityRegistry: engineRegistry,
      productionCategories: productionCategoryStatusSummary(),
      productionPlanner: describeProductionPlannerCatalog(),
      modeCompletionDimensions: describeModeCompletionDimensions(),
      modeCompletion,
      openLimitations: summarizeModeCompletionGaps(),
      fullyCompleteModes: modeCompletion.filter((mode) => mode.fullyComplete).map((mode) => mode.modeId),
      gpuInfrastructure: describeGpuInfrastructurePlan(),
      ownedInferenceWorker: resolveOwnedInferenceWorkerStatus(),
      ownedWorkerReadiness: assessOwnedWorkerReadiness(),
      customerExperience: {
        browserOnly: true,
        localGpuRequired: false,
        inferenceLocation: "Remote owned GPU worker after approval; conventional FFmpeg remains local/server fallback",
      },
      documentation: [
        "docs/SHARE_WITH_CHATGPT_EIGHT_CATEGORY_STATUS.md",
        "docs/VIDEO_EIGHT_CATEGORY_PROFESSIONAL_COMPLETION_ROADMAP.md",
        "docs/VIDEO_AI_ENGINES.md",
        "docs/VIDEO_AI_QUALITY_ACCEPTANCE.md",
        "docs/VIDEO_STUDIO_IN_APP_ACCEPTANCE.md",
        "docs/VIDEO_ONLY_PHASE.md",
        "docs/VIDEO_CAPABILITY_MATRIX.md",
        "docs/VIDEO_WORKFLOW_GAP_INVENTORY.md",
        "docs/VIDEO_GPU_HOSTING_PLAN.md",
        "infra/gpu/wan22-ti2v-a5000/README.md",
      ],
      honesty: {
        standalonePilotIsNotProductIntegration: true,
        professionalQualityVerified: false,
        ownedWorkerInAppE2EVerified: false,
        unsupportedCapabilitiesRemainGated: true,
        productionCategoriesAreWorkflowGuidesNotFakeDemos: true,
        animationDeferred: true,
        activeProductionCategoryCount: 8,
        videoOnlyPhaseActive: true,
        a40IsReferenceHardware: true,
        l40IsNotRequiredMilestone: true,
      },
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return apiError(error, "AI video capability status could not be loaded.");
  }
}
