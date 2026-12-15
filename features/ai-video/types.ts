export type VideoResolution = "HD" | "FULL_HD" | "4K";
export type VideoAspectRatio = "9:16" | "16:9" | "1:1" | "4:5" | "3:2";

export type VideoProviderCapabilities = {
  providerId: string;
  label: string;
  resolutions: VideoResolution[];
  aspectRatios: VideoAspectRatio[];
  maxDurationSeconds: number;
  voiceLanguages: string[];
  voiceGenders: Array<"male" | "female">;
  canRenderVideo: boolean;
  supportsResume: boolean;
  supportsCancellation: boolean;
};

export type VideoProviderStatus = {
  configured: boolean;
  providerId: string | null;
  label: string | null;
  capabilities: VideoProviderCapabilities | null;
  message: string;
};

export type VideoRenderProvider = {
  capabilities: VideoProviderCapabilities;
  render: (input: { projectId: string; workspaceId: string; jobId: string }) => Promise<void>;
};

/** AI generation is deliberately separate from a conventional FFmpeg render. */
export type VideoGenerationMode =
  | "TEXT_TO_VIDEO"
  | "IMAGE_TO_VIDEO"
  | "VIDEO_TO_VIDEO"
  | "CLIP_TO_VIDEO"
  | "IMAGE_SEQUENCE_TO_VIDEO"
  | "VIDEO_ENHANCEMENT"
  | "LONG_VIDEO_REPURPOSING"
  | "PRESENTATION_TO_VIDEO"
  | "PRODUCT_IMAGE_TO_MARKETING_VIDEO";

export type VideoGenerationCapabilities = {
  modes: VideoGenerationMode[];
  aspectRatios: VideoAspectRatio[];
  resolutions: VideoResolution[];
  maxDurationSeconds: number;
  voiceLanguages: string[];
  voiceGenders: Array<"male" | "female">;
  presenterStyles: string[];
  supportsCancellation: boolean;
};

export type VideoGenerationJobSnapshot = {
  providerJobId: string;
  state: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
  progress: number | null;
  safeMessage?: string;
};

/** Provider adapters submit and observe long-running work; they never run inside a web request. */
export type VideoGenerationProvider = {
  id: string;
  label: string;
  capabilities: VideoGenerationCapabilities;
  submit(input: {
    mode: VideoGenerationMode;
    prompt: string;
    durationSeconds: number;
    aspectRatio: VideoAspectRatio;
    resolution: VideoResolution;
    language: string;
    sourceAssetIds: string[];
    idempotencyKey: string;
    /** Tenant/owner isolation for owned workers. Never a browser secret. */
    ownerId?: string;
    /** Optional Image-to-Video / motion controls. Adapters ignore unknown fields safely. */
    negativePrompt?: string;
    motionDescription?: string;
    cameraMovement?: string;
    subjectPreservation?: "off" | "balanced" | "strict";
    visualConsistency?: "off" | "balanced" | "strict";
    /** Local path or URL for I2V when the owned worker can read it. */
    sourceImageUrl?: string;
  }): Promise<{ providerJobId: string }>;
  getJob(providerJobId: string, context?: { ownerId?: string }): Promise<VideoGenerationJobSnapshot>;
  cancel(providerJobId: string, context?: { ownerId?: string }): Promise<void>;
  readOutput(providerJobId: string, context?: { ownerId?: string }): Promise<AsyncIterable<Uint8Array>>;
};

export type VideoGenerationProviderStatus = {
  configured: boolean;
  providerId: string | null;
  label: string | null;
  capabilities: VideoGenerationCapabilities | null;
  message: string;
};
