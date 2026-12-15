import type { VideoProviderStatus } from "./types";
import type { VideoGenerationProvider, VideoGenerationProviderStatus } from "./types";

/** No renderer is installed. Capability claims must come from a real, reviewed provider adapter. */
export function resolveVideoProviderStatus(environment: NodeJS.ProcessEnv = process.env): VideoProviderStatus {
  if (environment.AI_VIDEO_PROVIDER?.trim()) {
    return {
      configured: false,
      providerId: null,
      label: null,
      capabilities: null,
      message: "The selected video provider has no verified renderer adapter in this build. Video export is disabled; briefs and storyboards can still be saved and edited.",
    };
  }
  return {
    configured: false,
    providerId: null,
    label: null,
    capabilities: null,
    message: "No video renderer is configured. Video settings are saved as production targets, not verified export promises. No video or voice generation is being called.",
  };
}

/** Resolves only an injected, verified asynchronous AI provider; FFmpeg is never treated as AI generation. */
export function resolveVideoGenerationProviderStatus(provider: VideoGenerationProvider | null | undefined): VideoGenerationProviderStatus {
  if (!provider) return {
    configured: false,
    providerId: null,
    label: null,
    capabilities: null,
    message:
      "No verified AI video-generation backend adapter is configured. " +
      "FFmpeg assembly does not generate scenes with AI. Wire an owned GPU/Wan worker (or approved bridge) via VIDEO_AI_PROVIDER.",
  };
  return {
    configured: true,
    providerId: provider.id,
    label: provider.label,
    capabilities: provider.capabilities,
    message: `AI ready for modes/limits reported by backend adapter "${provider.label}".`,
  };
}
