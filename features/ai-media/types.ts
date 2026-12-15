export type MediaProviderStatus = {
  configured: boolean;
  providerId: string | null;
  label: string | null;
  capabilities: Record<string, unknown> | null;
  message: string;
};

export type ImageGenerationRequest = {
  prompt: string;
  width: number;
  height: number;
  format: "png" | "jpeg" | "webp";
};

export type SpeechSynthesisRequest = {
  text: string;
  language: string;
  voiceId: string;
  speakingStyle: string;
  speed: number;
  pitch: number;
};

export type ImageGenerationProvider = {
  id: string;
  capabilities: { formats: Array<ImageGenerationRequest["format"]>; maxWidth: number; maxHeight: number };
  generateImage(request: ImageGenerationRequest): Promise<{ bytes: Uint8Array; mimeType: string }>;
};

export type SpeechSynthesisProvider = {
  id: string;
  capabilities: { languages: string[]; voices: Array<{ id: string; gender: "male" | "female" }>; maxCharacters: number };
  synthesize(request: SpeechSynthesisRequest): Promise<{ bytes: Uint8Array; mimeType: string; durationSeconds?: number }>;
};
