import { existsSync } from "node:fs";
import type { MediaProviderStatus } from "@/features/ai-media/types";
import { isApproved, requireApproval, type EnvMap } from "@/features/ai-video/adapters/approval";
import { resolveLocalTranscriptionProviderStatus } from "@/features/ai-media/speech-detection";

export type TranscriptionCue = { startSeconds: number; endSeconds: number; text: string };
export type TranscriptionProvider = {
  id: string;
  label: string;
  languages: string[];
  transcribe(input: { audioPathOrUrl: string; language?: string }): Promise<{ text: string; cues: TranscriptionCue[] }>;
};

export function discoverTranscriptionProvider(environment: EnvMap = process.env): TranscriptionProvider | null {
  const kind = (environment.ASR_PROVIDER?.trim() || "").toLowerCase();

  if (kind === "fixture") {
    return {
      id: "fixture-asr",
      label: "Fixture ASR (local tests)",
      languages: ["English"],
      async transcribe(input) {
        requireApproval("ASR_PROVIDER_APPROVED", "Fixture ASR", environment);
        const language = input.language || "English";
        return {
          text: `Fixture transcript (${language}) for ${input.audioPathOrUrl.slice(0, 80)}. Not a live Whisper result.`,
          cues: [
            { startSeconds: 0, endSeconds: 2.5, text: "Welcome to the conversation." },
            { startSeconds: 2.5, endSeconds: 5, text: "Here is the next beat." },
            { startSeconds: 5, endSeconds: 8, text: "Thanks for listening." },
          ],
        };
      },
    };
  }

  if (kind === "openai" || environment.OPENAI_API_KEY?.trim()) {
    const key = environment.OPENAI_API_KEY?.trim();
    if (!key) return null;
    return {
      id: "openai-whisper-api",
      label: "OpenAI Whisper API",
      languages: ["English", "Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Kannada", "Malayalam", "Punjabi", "Urdu"],
      async transcribe(input) {
        requireApproval("ASR_PROVIDER_APPROVED", "OpenAI Whisper API", environment);
        throw new Error(`OpenAI Whisper API adapter is ready but needs a multipart upload of ${input.audioPathOrUrl} after ASR_PROVIDER_APPROVED=true. No request was sent in this stub path without a local file reader binding.`);
      },
    };
  }

  if (kind === "indic-whisper" || environment.INDIC_WHISPER_HOME?.trim()) {
    const home = environment.INDIC_WHISPER_HOME?.trim();
    if (!home || !existsSync(home)) return null;
    return {
      id: "indic-whisper",
      label: "AI4Bharat IndicWhisper",
      languages: ["Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Kannada", "Malayalam", "Odia", "Punjabi", "Assamese", "Urdu"],
      async transcribe() {
        requireApproval("ASR_PROVIDER_APPROVED", "IndicWhisper", environment);
        throw new Error("IndicWhisper home is configured, but model weights were not approved for download/load. No transcription ran.");
      },
    };
  }

  if (kind === "whisper-cli" || environment.WHISPER_MODEL_PATH?.trim()) {
    const model = environment.WHISPER_MODEL_PATH?.trim();
    const bin = environment.WHISPER_CLI_PATH?.trim() || "whisper";
    if (model && !existsSync(model)) return null;
    return {
      id: "whisper-cli",
      label: "Local Whisper CLI",
      languages: ["English", "Hindi", "multilingual"],
      async transcribe() {
        requireApproval("ASR_PROVIDER_APPROVED", "Whisper CLI", environment);
        throw new Error(`Whisper CLI (${bin}) adapter requires an approved model load. No transcription ran and no weights were downloaded.`);
      },
    };
  }

  return null;
}

export async function resolveAsrCapabilityStatus(environment: EnvMap = process.env): Promise<MediaProviderStatus> {
  const provider = discoverTranscriptionProvider(environment);
  if (provider) {
    if (!isApproved("ASR_PROVIDER_APPROVED", environment)) {
      return {
        configured: false,
        providerId: provider.id,
        label: provider.label,
        capabilities: { languages: provider.languages },
        message: `ASR adapter "${provider.label}" is installed but ASR_PROVIDER_APPROVED is not true. Automatic transcription and AI highlight discovery stay blocked.`,
      };
    }
    return {
      configured: true,
      providerId: provider.id,
      label: provider.label,
      capabilities: { languages: provider.languages },
      message: `ASR adapter "${provider.label}" is approved for live transcription.`,
    };
  }
  return resolveLocalTranscriptionProviderStatus(environment);
}
