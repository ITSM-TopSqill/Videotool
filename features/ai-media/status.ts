import type { MediaProviderStatus } from "./types";
import { resolveLocalSpeechProviderStatus, resolveLocalTranscriptionProviderStatus } from "./speech-detection";

export function imageProviderStatus(): MediaProviderStatus {
  return { configured: false, providerId: null, label: null, capabilities: null, message: "No image generation provider is configured. Image creation and export are unavailable." };
}

/** Synchronous conservative status used by UI/tests. Does not claim synthesis is available. */
export function speechProviderStatus(): MediaProviderStatus {
  return { configured: false, providerId: null, label: null, capabilities: null, message: "No speech provider is configured. Voice options can be saved as settings, but audio is not synthesized." };
}

/** Optional PATH/env probe for Piper/eSpeak/Indic-TTS homes. Never downloads weights. */
export async function resolveSpeechProviderStatus(environment: NodeJS.ProcessEnv = process.env) {
  return resolveLocalSpeechProviderStatus(environment);
}

export async function resolveTranscriptionProviderStatus(environment: NodeJS.ProcessEnv = process.env) {
  return resolveLocalTranscriptionProviderStatus(environment);
}

export function researchProviderStatus(): MediaProviderStatus {
  return {
    configured: false,
    providerId: null,
    label: null,
    capabilities: null,
    message: "No research provider is configured. Claims and sources must be entered manually; the app never invents citations.",
  };
}
