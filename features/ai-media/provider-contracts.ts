/**
 * Shared adapter contracts for ASR / TTS / presenter / diarization.
 * Separates fixture vs production statuses; adds timeout, cancel, retry helpers.
 */

import { isApproved, type EnvMap } from "@/features/ai-video/adapters/approval";

export type AdapterKind = "fixture" | "production" | "unavailable";

export type AdapterContractStatus = {
  domain: "asr" | "diarization" | "tts" | "presenter";
  providerId: string | null;
  kind: AdapterKind;
  approved: boolean;
  configured: boolean;
  message: string;
  supportsCancel: boolean;
  supportsRetry: boolean;
  requiresConsent: boolean;
};

export class ProviderTimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderTimeoutError";
  }
}

export class ProviderCancelledError extends Error {
  constructor(message = "Provider operation cancelled.") {
    super(message);
    this.name = "ProviderCancelledError";
  }
}

export type ProviderCallOptions = {
  timeoutMs?: number;
  signal?: AbortSignal;
  retries?: number;
  retryDelayMs?: number;
};

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ProviderCancelledError());
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new ProviderCancelledError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** Run an async provider op with timeout, abort, and limited retries. */
export async function runProviderCall<T>(
  label: string,
  operation: (signal: AbortSignal) => Promise<T>,
  options: ProviderCallOptions = {},
): Promise<T> {
  const timeoutMs = options.timeoutMs ?? 30_000;
  const retries = Math.max(0, options.retries ?? 0);
  const retryDelayMs = options.retryDelayMs ?? 250;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (options.signal?.aborted) throw new ProviderCancelledError();
    const controller = new AbortController();
    const onOuterAbort = () => controller.abort();
    options.signal?.addEventListener("abort", onOuterAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const result = await operation(controller.signal);
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onOuterAbort);
      return result;
    } catch (error) {
      clearTimeout(timer);
      options.signal?.removeEventListener("abort", onOuterAbort);
      lastError = error;
      if (options.signal?.aborted || controller.signal.aborted) {
        if (options.signal?.aborted) throw new ProviderCancelledError();
        throw new ProviderTimeoutError(`${label} timed out after ${timeoutMs}ms.`);
      }
      if (attempt < retries) {
        await sleep(retryDelayMs * (attempt + 1), options.signal);
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`${label} failed.`);
}

export type AsrRequest = { audioPathOrUrl: string; language?: string };
export type AsrResponse = { text: string; cues: Array<{ startSeconds: number; endSeconds: number; text: string }> };

export function validateAsrRequest(raw: unknown): AsrRequest {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("ASR request must be an object.");
  const input = raw as Record<string, unknown>;
  if (typeof input.audioPathOrUrl !== "string" || !input.audioPathOrUrl.trim()) {
    throw new Error("ASR request requires audioPathOrUrl.");
  }
  return {
    audioPathOrUrl: input.audioPathOrUrl.trim().slice(0, 2000),
    language: typeof input.language === "string" ? input.language.trim().slice(0, 80) : undefined,
  };
}

export function validateAsrResponse(raw: unknown): AsrResponse {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("ASR response must be an object.");
  const input = raw as Record<string, unknown>;
  if (typeof input.text !== "string") throw new Error("ASR response text is required.");
  if (!Array.isArray(input.cues)) throw new Error("ASR response cues must be an array.");
  const cues = input.cues.map((cue, index) => {
    if (typeof cue !== "object" || cue === null) throw new Error(`ASR cue ${index + 1} is invalid.`);
    const row = cue as Record<string, unknown>;
    if (typeof row.startSeconds !== "number" || typeof row.endSeconds !== "number" || typeof row.text !== "string") {
      throw new Error(`ASR cue ${index + 1} is missing fields.`);
    }
    return { startSeconds: row.startSeconds, endSeconds: row.endSeconds, text: row.text };
  });
  return { text: input.text, cues };
}

export type TtsRequest = {
  text: string;
  language: string;
  voiceId: string;
  speakingStyle: string;
  speed: number;
  pitch: number;
};

export function validateTtsRequest(raw: unknown): TtsRequest {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("TTS request must be an object.");
  const input = raw as Record<string, unknown>;
  if (typeof input.text !== "string" || input.text.trim().length < 1) throw new Error("TTS text is required.");
  return {
    text: input.text.trim().slice(0, 5000),
    language: typeof input.language === "string" ? input.language.slice(0, 80) : "English",
    voiceId: typeof input.voiceId === "string" ? input.voiceId.slice(0, 120) : "default",
    speakingStyle: typeof input.speakingStyle === "string" ? input.speakingStyle.slice(0, 80) : "Clear",
    speed: typeof input.speed === "number" && Number.isFinite(input.speed) ? input.speed : 1,
    pitch: typeof input.pitch === "number" && Number.isFinite(input.pitch) ? input.pitch : 0,
  };
}

export type PresenterRequest = {
  script: string;
  voiceAssetUrl?: string;
  avatarId?: string;
  likenessConsentGranted: boolean;
};

export function validatePresenterRequest(raw: unknown): PresenterRequest {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error("Presenter request must be an object.");
  const input = raw as Record<string, unknown>;
  if (typeof input.script !== "string" || input.script.trim().length < 8) {
    throw new Error("Presenter script must be at least 8 characters.");
  }
  if (input.likenessConsentGranted !== true) {
    throw new Error("Likeness/voice consent must be granted before presenter jobs.");
  }
  return {
    script: input.script.trim().slice(0, 4000),
    voiceAssetUrl: typeof input.voiceAssetUrl === "string" ? input.voiceAssetUrl : undefined,
    avatarId: typeof input.avatarId === "string" ? input.avatarId : undefined,
    likenessConsentGranted: true,
  };
}

export function classifyAdapterKind(providerId: string | null | undefined): AdapterKind {
  if (!providerId) return "unavailable";
  return providerId.includes("fixture") ? "fixture" : "production";
}

export function describeAdapterContract(input: {
  domain: AdapterContractStatus["domain"];
  providerId: string | null;
  approvalFlag: "ASR_PROVIDER_APPROVED" | "SPEECH_PROVIDER_APPROVED" | "PRESENTER_PROVIDER_APPROVED";
  environment?: EnvMap;
  requiresConsent?: boolean;
}): AdapterContractStatus {
  const kind = classifyAdapterKind(input.providerId);
  const approved = isApproved(input.approvalFlag, input.environment || process.env);
  const configured = Boolean(input.providerId);
  return {
    domain: input.domain,
    providerId: input.providerId,
    kind,
    approved,
    configured,
    supportsCancel: true,
    supportsRetry: true,
    requiresConsent: Boolean(input.requiresConsent),
    message: !configured
      ? `${input.domain} adapter not configured.`
      : !approved
        ? `${input.domain} adapter "${input.providerId}" is ${kind} but ${input.approvalFlag} is not true.`
        : `${input.domain} adapter "${input.providerId}" (${kind}) is approved${input.requiresConsent ? "; consent still required per job" : ""}.`,
  };
}
