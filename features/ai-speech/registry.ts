import { existsSync } from "node:fs";
import type { MediaProviderStatus, SpeechSynthesisProvider } from "@/features/ai-media/types";
import { isApproved, requireApproval, type EnvMap } from "@/features/ai-video/adapters/approval";
import { resolveLocalSpeechProviderStatus } from "@/features/ai-media/speech-detection";

const INDIC_LANGUAGES = [
  "Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Kannada", "Malayalam",
  "Punjabi", "Odia", "Assamese", "Urdu", "Indian English",
];

/** Replaceable speech providers. Synthesis executes only when SPEECH_PROVIDER_APPROVED=true. */
/** Minimal valid-ish WAV header + silence for fixture TTS (no paid API). */
function silentWavBytes(durationSeconds = 1): Uint8Array {
  const sampleRate = 16000;
  const samples = Math.max(1, Math.floor(sampleRate * durationSeconds));
  const dataSize = samples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) view.setUint8(offset + i, value.charCodeAt(i));
  };
  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, dataSize, true);
  return new Uint8Array(buffer);
}

export function discoverSpeechProvider(environment: EnvMap = process.env): SpeechSynthesisProvider | null {
  const kind = (environment.SPEECH_PROVIDER?.trim() || "").toLowerCase();

  if (kind === "fixture") {
    return {
      id: "fixture-tts",
      capabilities: {
        languages: ["English", "Indian English"],
        voices: [{ id: "fixture-female", gender: "female" }, { id: "fixture-male", gender: "male" }],
        maxCharacters: 4000,
      },
      async synthesize(request) {
        requireApproval("SPEECH_PROVIDER_APPROVED", "Fixture TTS", environment);
        const seconds = Math.min(8, Math.max(1, Math.ceil(request.text.length / 18)));
        return { bytes: silentWavBytes(seconds), mimeType: "audio/wav" };
      },
    };
  }

  if (kind === "azure" || environment.AZURE_SPEECH_KEY?.trim()) {
    const key = environment.AZURE_SPEECH_KEY?.trim();
    const region = environment.AZURE_SPEECH_REGION?.trim();
    if (!key || !region) return kind === "azure" ? null : null;
    return {
      id: "azure-neural-tts",
      capabilities: { languages: INDIC_LANGUAGES, voices: [{ id: "hi-IN-SwaraNeural", gender: "female" }, { id: "hi-IN-MadhurNeural", gender: "male" }], maxCharacters: 5000 },
      async synthesize(request) {
        requireApproval("SPEECH_PROVIDER_APPROVED", "Azure Neural TTS", environment);
        const voice = request.voiceId || "hi-IN-SwaraNeural";
        const ssml = `<speak version='1.0' xml:lang='hi-IN'><voice name='${voice}'>${escapeXml(request.text.slice(0, 5000))}</voice></speak>`;
        const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
          method: "POST",
          headers: {
            "Ocp-Apim-Subscription-Key": key,
            "Content-Type": "application/ssml+xml",
            "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
          },
          body: ssml,
        });
        if (!response.ok) throw new Error(`Azure TTS failed (${response.status}).`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        return { bytes, mimeType: "audio/mpeg" };
      },
    };
  }

  if (kind === "indic-parler" || environment.INDIC_PARLER_HOME?.trim()) {
    const home = environment.INDIC_PARLER_HOME?.trim();
    if (!home || !existsSync(home)) return null;
    return {
      id: "indic-parler-tts",
      capabilities: { languages: INDIC_LANGUAGES, voices: [{ id: "default-female", gender: "female" }, { id: "default-male", gender: "male" }], maxCharacters: 4000 },
      async synthesize() {
        requireApproval("SPEECH_PROVIDER_APPROVED", "Indic Parler-TTS", environment);
        throw new Error("Indic Parler-TTS home is configured, but model weights were not approved for download/load. No audio was synthesized.");
      },
    };
  }

  if (kind === "piper" || environment.PIPER_MODEL_PATH?.trim()) {
    const model = environment.PIPER_MODEL_PATH?.trim();
    if (!model || !existsSync(model)) return null;
    return {
      id: "local-piper",
      capabilities: { languages: ["English", "Indian English"], voices: [{ id: "piper", gender: "female" }], maxCharacters: 4000 },
      async synthesize() {
        requireApproval("SPEECH_PROVIDER_APPROVED", "Piper TTS", environment);
        throw new Error("Piper model path is set; spawn synthesis after SPEECH_PROVIDER_APPROVED=true. Indian-language coverage depends on the voice model.");
      },
    };
  }

  return null;
}

export async function resolveSpeechCapabilityStatus(environment: EnvMap = process.env): Promise<MediaProviderStatus> {
  const provider = discoverSpeechProvider(environment);
  if (provider) {
    if (!isApproved("SPEECH_PROVIDER_APPROVED", environment)) {
      return {
        configured: false,
        providerId: provider.id,
        label: provider.id,
        capabilities: provider.capabilities as unknown as Record<string, unknown>,
        message: `Speech adapter "${provider.id}" is installed but SPEECH_PROVIDER_APPROVED is not true. No synthesis will run. See docs/VIDEO_AI_ENGINES.md.`,
      };
    }
    return {
      configured: true,
      providerId: provider.id,
      label: provider.id,
      capabilities: provider.capabilities as unknown as Record<string, unknown>,
      message: `Speech adapter "${provider.id}" is approved for live synthesis within its language limits.`,
    };
  }
  return resolveLocalSpeechProviderStatus(environment);
}

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
