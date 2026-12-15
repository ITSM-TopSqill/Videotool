import { execFile as execFileCallback } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import type { MediaProviderStatus } from "./types";

const execFile = promisify(execFileCallback);
let speechCache: { expires: number; value: MediaProviderStatus } | undefined;
let asrCache: { expires: number; value: MediaProviderStatus } | undefined;

async function commandReports(bin: string, args: string[]) {
  try {
    const result = await execFile(bin, args, { timeout: 4000, windowsHide: true, maxBuffer: 256 * 1024 });
    return Boolean((result.stdout || result.stderr || "").trim());
  } catch {
    return false;
  }
}

type EnvMap = NodeJS.ProcessEnv | Record<string, string | undefined>;

/** Detects optional local TTS binaries already on PATH. Never downloads weights. */
export async function resolveLocalSpeechProviderStatus(environment: EnvMap = process.env, force = false): Promise<MediaProviderStatus> {
  if (!force && speechCache && speechCache.expires > Date.now()) return speechCache.value;
  const piper = environment.PIPER_PATH?.trim() || "piper";
  const espeak = environment.ESPEAK_PATH?.trim() || (process.platform === "win32" ? "espeak-ng" : "espeak-ng");
  const piperOk = await commandReports(piper, ["--help"]);
  const espeakOk = await commandReports(espeak, ["--version"]);
  let value: MediaProviderStatus;
  if (piperOk) {
    value = {
      configured: true,
      providerId: "local-piper",
      label: "Local Piper TTS",
      capabilities: null,
      message: "Piper CLI is detectable. Synthesis remains disabled until a voice model path is approved and configured (PIPER_MODEL_PATH). Indian-language coverage depends on the chosen voice model.",
    };
  } else if (espeakOk) {
    value = {
      configured: true,
      providerId: "local-espeak",
      label: "Local eSpeak NG",
      capabilities: null,
      message: "eSpeak NG is detectable for basic synthesis experiments. Quality and Indic coverage are limited; treat as a capability probe, not a commercial Indian-language voice product.",
    };
  } else if (environment.INDIC_TTS_HOME?.trim() && existsSync(environment.INDIC_TTS_HOME)) {
    value = {
      configured: false,
      providerId: null,
      label: null,
      capabilities: null,
      message: "INDIC_TTS_HOME points at a directory, but the runtime was not activated. AI4Bharat Indic-TTS requires approved weight/install steps before synthesis.",
    };
  } else {
    value = {
      configured: false,
      providerId: null,
      label: null,
      capabilities: null,
      message: "No local speech synthesizer is configured. Recorded voice clips can still be mixed conventionally. Piper/eSpeak/Indic-TTS were not found or not approved.",
    };
  }
  speechCache = { expires: Date.now() + 30_000, value };
  return value;
}

/** Detects optional local ASR CLIs. Never downloads Whisper/IndicWhisper weights. */
export async function resolveLocalTranscriptionProviderStatus(environment: EnvMap = process.env, force = false): Promise<MediaProviderStatus> {
  if (!force && asrCache && asrCache.expires > Date.now()) return asrCache.value;
  const whisper = environment.WHISPER_CLI_PATH?.trim() || "whisper";
  const whisperOk = await commandReports(whisper, ["--help"]);
  let value: MediaProviderStatus;
  if (whisperOk) {
    value = {
      configured: true,
      providerId: "local-whisper-cli",
      label: "Local Whisper CLI",
      capabilities: null,
      message: "A Whisper CLI is detectable. Transcription jobs stay blocked until a model size is approved for download/use and a worker adapter is enabled.",
    };
  } else if (environment.INDIC_WHISPER_HOME?.trim() && existsSync(environment.INDIC_WHISPER_HOME)) {
    value = {
      configured: false,
      providerId: null,
      label: null,
      capabilities: null,
      message: "INDIC_WHISPER_HOME is set, but the ASR runtime is not activated. No automatic transcription will run.",
    };
  } else {
    value = {
      configured: false,
      providerId: null,
      label: null,
      capabilities: null,
      message: "No local transcription engine is configured. Caption cues must be entered manually. Automatic highlight discovery is unavailable.",
    };
  }
  asrCache = { expires: Date.now() + 30_000, value };
  return value;
}

export function clearSpeechDetectionCaches() {
  speechCache = undefined;
  asrCache = undefined;
}
