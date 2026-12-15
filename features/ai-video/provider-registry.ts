import type { VideoGenerationMode, VideoGenerationProvider, VideoGenerationProviderStatus } from "./types";
import { resolveVideoGenerationProviderStatus } from "./providers";
import { createFalKlingV3Native4kProvider, createFalVideoProvider } from "./adapters/fal";
import { createRunwayVideoProvider } from "./adapters/runway";
import { createWan21LocalProvider } from "./adapters/wan21-local";
import { createOwnedWanWorkerProvider } from "./adapters/owned-wan-worker";
import { createPrunaVideoProvider } from "./adapters/pruna";
import { isApproved, type EnvMap } from "./adapters/approval";

const ALL_MODES: VideoGenerationMode[] = [
  "TEXT_TO_VIDEO", "IMAGE_TO_VIDEO", "VIDEO_TO_VIDEO", "CLIP_TO_VIDEO",
  "IMAGE_SEQUENCE_TO_VIDEO", "VIDEO_ENHANCEMENT", "LONG_VIDEO_REPURPOSING",
  "PRESENTATION_TO_VIDEO", "PRODUCT_IMAGE_TO_MARKETING_VIDEO",
];

/**
 * Discovers a replaceable AI video provider from env.
 * "Provider" = approved generation backend adapter (owned GPU/Wan worker, or optional SaaS bridge).
 * Conventional FFmpeg export is a separate renderer and is never treated as AI generation.
 * Live network/CLI execution still requires VIDEO_AI_PROVIDER_APPROVED=true inside adapters.
 */
export function discoverVideoGenerationProvider(environment: EnvMap = process.env, fetchImpl: typeof fetch = fetch, requestedProviderId?: string | null): VideoGenerationProvider | null {
  if (requestedProviderId) {
    if (requestedProviderId === "pruna-p-video" || requestedProviderId === "pruna") return createPrunaVideoProvider(environment, fetchImpl);
    if (requestedProviderId === "fal-minimax-h3-turbo" || requestedProviderId === "fal") return createFalVideoProvider(environment, fetchImpl);
    if (requestedProviderId === "fal-kling-v3-4k") return createFalKlingV3Native4kProvider(environment, fetchImpl);
    if (requestedProviderId === "runway-dev" || requestedProviderId === "runway") return createRunwayVideoProvider(environment, fetchImpl);
    if (requestedProviderId === "owned-wan-worker") return createOwnedWanWorkerProvider(environment, fetchImpl);
    return null;
  }
  const kind = (environment.VIDEO_AI_PROVIDER?.trim() || "").toLowerCase();
  if (kind === "owned" || kind === "owned-wan" || kind === "wan22-owned") {
    return createOwnedWanWorkerProvider(environment, fetchImpl);
  }
  if (kind === "fal" || kind === "fal.ai") return createFalVideoProvider(environment, fetchImpl);
  if (kind === "pruna") return createPrunaVideoProvider(environment, fetchImpl);
  if (kind === "runway") return createRunwayVideoProvider(environment, fetchImpl);
  if (kind === "wan21" || kind === "wan2.1") return createWan21LocalProvider(environment);
  // Prefer our owned worker when URL+token are configured (still gated by approval on submit).
  const owned = createOwnedWanWorkerProvider(environment, fetchImpl);
  if (owned) return owned;
  if (environment.FAL_KEY?.trim() || environment.VIDEO_AI_API_KEY?.trim() && environment.VIDEO_AI_PROVIDER?.trim().toLowerCase() === "fal") return createFalVideoProvider(environment, fetchImpl);
  if (environment.RUNWAY_API_KEY?.trim()) return createRunwayVideoProvider(environment, fetchImpl);
  return createWan21LocalProvider(environment);
}

export function resolveConfiguredVideoGenerationStatus(environment: EnvMap = process.env, fetchImpl: typeof fetch = fetch, requestedProviderId?: string | null): VideoGenerationProviderStatus {
  const provider = discoverVideoGenerationProvider(environment, fetchImpl, requestedProviderId);
  if (provider) {
    const status = resolveVideoGenerationProviderStatus(provider);
    if (!isApproved("VIDEO_AI_PROVIDER_APPROVED", environment)) {
      return {
        configured: false,
        providerId: provider.id,
        label: provider.label,
        capabilities: provider.capabilities,
        message:
          (provider.id === "fal-minimax-h3-turbo"
            ? `fal.ai MiniMax H3 Max Turbo is wired at about ₹1.40 per generated second (about ₹7 for 5 seconds), before taxes and exchange-rate variation. `
            : provider.id === "fal-kling-v3-4k"
              ? `Kling V3 Native 4K is wired at about ₹38.64 per generated second (about ₹193 for 5 seconds), before taxes and exchange-rate variation. `
            : `Backend adapter "${provider.label}" is wired. `) +
          `Set VIDEO_AI_PROVIDER_APPROVED=true only when ready to authorize paid generation. FFmpeg Export MP4 stays separate.`,
      };
    }
    return {
      ...status,
      message:
        (provider.id === "fal-minimax-h3-turbo"
          ? `AI ready via fal.ai MiniMax H3 Max Turbo; estimated rate about ₹1.40 per generated second (about ₹7 for 5 seconds), before taxes and exchange-rate variation. `
          : provider.id === "fal-kling-v3-4k"
            ? `AI ready via Kling V3 Native 4K on fal; estimated rate about ₹38.64 per generated second (about ₹193 for 5 seconds), before taxes and exchange-rate variation. `
          : `AI ready via "${provider.label}". `) +
        `Live generation calls are paid; conventional FFmpeg export is separate.`,
    };
  }
  if (requestedProviderId) {
    const setup = requestedProviderId === "pruna-p-video" || requestedProviderId === "pruna" ? "Set PRUNA_API_KEY to enable Pruna P-Video."
      : requestedProviderId === "runway-dev" || requestedProviderId === "runway" ? "Set RUNWAY_API_KEY to enable Runway."
      : requestedProviderId === "fal-kling-v3-4k" ? "Set FAL_KEY to enable Kling V3 Native 4K via fal."
          : requestedProviderId === "fal-minimax-h3-turbo" || requestedProviderId === "fal" ? "Set FAL_KEY to enable fal.ai."
          : `Provider "${requestedProviderId}" is not supported.`;
    return { configured: false, providerId: requestedProviderId, label: null, capabilities: null, message: setup };
  }
  if (environment.VIDEO_AI_PROVIDER?.trim()) {
    return {
      configured: false,
      providerId: null,
      label: null,
      capabilities: null,
      message:
        `VIDEO_AI_PROVIDER is set to "${environment.VIDEO_AI_PROVIDER}", but its credentials or worker settings are missing. ` +
        `Set PRUNA_API_KEY for Pruna, FAL_KEY for fal.ai, RUNWAY_API_KEY for Runway, or OWNED_INFERENCE_WORKER_* for the owned Wan worker.`,
    };
  }
  const empty = resolveVideoGenerationProviderStatus(null);
  return {
    ...empty,
    message:
      "No AI video backend is configured. Choose a provider per shot and add its server-side key (PRUNA_API_KEY, FAL_KEY, or RUNWAY_API_KEY). Set VIDEO_AI_PROVIDER_APPROVED=true only when ready to authorize paid generation. FFmpeg Export MP4 remains separate.",
  };
}

export function supportedGenerationModes(): VideoGenerationMode[] {
  return [...ALL_MODES];
}

export function describeVideoAdapterCatalog() {
  return [
    { id: "pruna-p-video", label: "Pruna P-Video-2-Pro (5–15s, up to 4K)", env: "PRUNA_API_KEY + VIDEO_AI_PROVIDER_APPROVED=true" },
    { id: "owned-wan-worker", label: "Owned Wan 2.2 TI2V worker", env: "VIDEO_AI_PROVIDER=owned + OWNED_INFERENCE_WORKER_URL + OWNED_INFERENCE_WORKER_TOKEN + VIDEO_AI_PROVIDER_APPROVED=true" },
    { id: "fal", label: "fal.ai MiniMax H3 Max Turbo (budget) / configurable routes", env: "VIDEO_AI_PROVIDER=fal + FAL_KEY + VIDEO_AI_PROVIDER_APPROVED=true" },
    { id: "fal-kling-v3-4k", label: "Kling V3 Native 4K via fal", env: "FAL_KEY + VIDEO_AI_PROVIDER_APPROVED=true" },
    { id: "runway", label: "Runway Developer API", env: "VIDEO_AI_PROVIDER=runway + RUNWAY_API_KEY + VIDEO_AI_PROVIDER_APPROVED=true" },
    { id: "wan21", label: "Local Wan2.1 CLI", env: "VIDEO_AI_PROVIDER=wan21 + WAN21_HOME + VIDEO_AI_PROVIDER_APPROVED=true + approved weights" },
  ];
}

export function listVideoGenerationProviderOptions(environment: EnvMap = process.env, fetchImpl: typeof fetch = fetch) {
  const catalog = [
    { id: "pruna-p-video", label: "Pruna P-Video-2-Pro", credentials: "PRUNA_API_KEY", pricing: "Budget option for final clips too · 5–15s · 4K is upscaled from 768p · 4K cost mode ≈ ₹48/5s, ₹2,898/5min" },
    { id: "runway-dev", label: "Runway Developer API", credentials: "RUNWAY_API_KEY", pricing: "Gen-4 Turbo ≈ ₹23/5s · Kling 4 via Runway: native 4K ≈ ₹253/5s" },
    { id: "fal-minimax-h3-turbo", label: "fal.ai MiniMax H3 Max Turbo", credentials: "FAL_KEY", pricing: "H3 Max Turbo ≈ ₹12/5s; fal Kling V3 native 4K ≈ ₹193/5s" },
    { id: "fal-kling-v3-4k", label: "Kling V3 Native 4K via fal", credentials: "FAL_KEY", pricing: "Native 4K + generated audio · ≈ ₹193/5s · 3–15s clips" },
  ];
  return catalog.map((entry) => {
    const provider = discoverVideoGenerationProvider(environment, fetchImpl, entry.id);
    const approved = isApproved("VIDEO_AI_PROVIDER_APPROVED", environment);
    return {
      ...entry,
      configured: Boolean(provider),
      approved,
      ready: Boolean(provider && approved),
      capabilities: provider?.capabilities ?? null,
      message: provider ? (approved ? "Ready for approved paid requests." : "Credentials found; paid generation remains disabled until approved.") : `Setup required: ${entry.credentials}.`,
    };
  });
}
