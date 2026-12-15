import type { VideoCreationMode } from "@/features/ai-video/modes";

/** Mandatory completion dimensions — a mode is not “done” from UI/FFmpeg alone. */
export type ModeCompletionDimension =
  | "A_ui"
  | "B_backend_db"
  | "C_conventional_processing"
  | "D_ai_model_integration"
  | "E_successful_ai_inference"
  | "F_output_quality_validation"
  | "G_editing_export";

export type DimensionStatus =
  | "not_started"
  | "in_development"
  | "implemented_unverified"
  | "verified_working"
  | "blocked_hardware"
  | "blocked_approval"
  | "blocked_dependency";

export type ModeCompletionRecord = {
  modeId: VideoCreationMode;
  name: string;
  dimensions: Record<ModeCompletionDimension, { status: DimensionStatus; evidence: string }>;
  fullyComplete: boolean;
  openLimitations: string[];
};

const DIMENSION_LABELS: Record<ModeCompletionDimension, string> = {
  A_ui: "A. User interface completion",
  B_backend_db: "B. Backend and database completion",
  C_conventional_processing: "C. Conventional processing completion",
  D_ai_model_integration: "D. Actual AI model integration",
  E_successful_ai_inference: "E. Successful real AI inference",
  F_output_quality_validation: "F. Output quality validation",
  G_editing_export: "G. Editing and export completion",
};

function dim(status: DimensionStatus, evidence: string) {
  return { status, evidence };
}

/**
 * Authoritative product-completion matrix for Video Studio modes.
 * Conventional success never marks D/E complete. Limitations stay open requirements.
 */
export function getVideoModeCompletionMatrix(): ModeCompletionRecord[] {
  const records: ModeCompletionRecord[] = [
    {
      modeId: "text-to-video",
      name: "Text-to-Video",
      dimensions: {
        A_ui: dim("verified_working", "Brief/script/prepare panel, mode cards, storyboard editor, preview/export."),
        B_backend_db: dim("verified_working", "Projects, versions, assets, render jobs, generation jobs, text-to-video-prepare API."),
        C_conventional_processing: dim("verified_working", "Text-card Sharp PNGs + FFmpeg MP4; evidence text-to-video-latest.mp4. Preserved as fallback."),
        D_ai_model_integration: dim(
          "implemented_unverified",
          "Owned Wan worker adapter preferred when OWNED_INFERENCE_WORKER_* configured; fal/Runway/Wan21 remain replaceable. Live in-app job requires running worker + VIDEO_AI_PROVIDER_APPROVED.",
        ),
        E_successful_ai_inference: dim(
          "verified_working",
          "Genuine Wan 2.2 TI2V-5B T2V executed on Secure A40 (standalone Pod). Evidence: wan-a40-t2v.mp4. Execution ≠ professional quality; in-app path wired but not live-verified.",
        ),
        F_output_quality_validation: dim(
          "implemented_unverified",
          "Technical probe OK (H.264 704×1280 ~2s). Professional quality NOT verified — short duration, subtle motion, SDPA fallback. See docs/VIDEO_AI_QUALITY_ACCEPTANCE.md.",
        ),
        G_editing_export: dim("verified_working", "Scene edit, timeline, captions, brand, worker export, download/preview."),
      },
      fullyComplete: false,
      openLimitations: [
        "Professional AI quality gates open (5–10s target, motion/subject/temporal) — docs/VIDEO_AI_QUALITY_ACCEPTANCE.md",
        "In-app E2E against a live owned worker host still open (no unpaid GPU rental)",
        "A40 pilot is reference evidence; L40 not required; no new GPU spend without authorization",
      ],
    },
    {
      modeId: "image-to-video",
      name: "Image-to-Video",
      dimensions: {
        A_ui: dim("verified_working", "Multi-image select, prompt/negative/motion/camera/subject/consistency panel."),
        B_backend_db: dim("verified_working", "image-to-video-prepare API; generation jobs with I2V option headers."),
        C_conventional_processing: dim("verified_working", "Still-scene assembly MP4; evidence image-to-video-latest.mp4. Not Ken Burns-as-AI."),
        D_ai_model_integration: dim(
          "implemented_unverified",
          "Owned Wan adapter stages workspace stills via authenticated /v1/assets/upload; other I2V adapters remain available. Capability-gated to T2V/I2V only.",
        ),
        E_successful_ai_inference: dim(
          "verified_working",
          "Genuine Wan TI2V-5B I2V executed on Secure A40. wan-a40-i2v.mp4 conditioned on a geometric test still — proves pipeline, not product I2V quality.",
        ),
        F_output_quality_validation: dim(
          "implemented_unverified",
          "Circle/teal look is expected from PIL placeholder conditioning + mismatched ‘leaves’ prompt. Not professional I2V acceptance. See VIDEO_AI_QUALITY_ACCEPTANCE.md.",
        ),
        G_editing_export: dim("verified_working", "Shared storyboard/export path."),
      },
      fullyComplete: false,
      openLimitations: [
        "I2V acceptance requires photographic stills + aligned prompts; no geometric placeholders",
        "In-app owned-worker I2V E2E still open pending approved host",
      ],
    },
    {
      modeId: "video-to-video",
      name: "Video-to-Video",
      dimensions: {
        A_ui: dim("verified_working", "Source clip, trim, duration, restyle notes, source audio panel."),
        B_backend_db: dim("verified_working", "buildVideoToVideoScenes + generation VIDEO_TO_VIDEO mode on jobs."),
        C_conventional_processing: dim("verified_working", "Clip reframe/trim/caption/brand via FFmpeg; prior clip-trim MP4 evidence."),
        D_ai_model_integration: dim("implemented_unverified", "fal Kling edit + Runway V2V routes; transform prompt compose added."),
        E_successful_ai_inference: dim("blocked_approval", "No generative V2V transformation run."),
        F_output_quality_validation: dim("implemented_unverified", "Conventional re-encode validated historically; AI transform quality open."),
        G_editing_export: dim("verified_working", "Trim/policy/export path shared."),
      },
      fullyComplete: false,
      openLimitations: ["Genuine generative video-to-video transformation not executed"],
    },
    {
      modeId: "clip-to-video",
      name: "Clip-to-Video",
      dimensions: {
        A_ui: dim("verified_working", "Multi-clip/image picker + narration seed builder."),
        B_backend_db: dim("verified_working", "buildClipToVideoScenes + project persistence."),
        C_conventional_processing: dim("verified_working", "Multi-clip assembly with trim/audio policies; MP4 evidence exists."),
        D_ai_model_integration: dim("in_development", "Optional CLIP_TO_VIDEO adapter mode exists; not a generative editor yet."),
        E_successful_ai_inference: dim("blocked_approval", "No AI clip synthesis run."),
        F_output_quality_validation: dim("verified_working", "Conventional multi-scene MP4 inspected in prior acceptance."),
        G_editing_export: dim("verified_working", "Storyboard edit + export."),
      },
      fullyComplete: false,
      openLimitations: ["AI-assisted clip generation remains open; conventional composition is the shipped path"],
    },
    {
      modeId: "video-enhancement",
      name: "Existing video enhancement and transformation",
      dimensions: {
        A_ui: dim("verified_working", "Enhancement panel shares V2V prepare + dedicated enhancement controls."),
        B_backend_db: dim("verified_working", "Enhancement prepare API + VIDEO_ENHANCEMENT generation mode."),
        C_conventional_processing: dim("verified_working", "FFmpeg scale/hqdn3d/minterpolate pipeline with inspected MP4 evidence."),
        D_ai_model_integration: dim("implemented_unverified", "Provider enhancement routes mapped; catalog lists AI upscalers as future backends."),
        E_successful_ai_inference: dim("blocked_approval", "No AI restoration/upscale model inference executed."),
        F_output_quality_validation: dim("implemented_unverified", "Conventional enhancement output probed; AI quality open."),
        G_editing_export: dim("verified_working", "Enhanced asset export into library path."),
      },
      fullyComplete: false,
      openLimitations: [
        "Conventional FFmpeg filters ≠ AI enhancement",
        "AI denoise/upscale/interpolation models not approved/downloaded",
      ],
    },
    {
      modeId: "long-video-repurposing",
      name: "Long-video-to-short-reels",
      dimensions: {
        A_ui: dim("verified_working", "Manual ranges, multi-reel edit/reorder/export UI, optional pasted-transcript heuristic scoring (not ASR)."),
        B_backend_db: dim("verified_working", "reel_collection + reel-pack jobs + usage."),
        C_conventional_processing: dim("verified_working", "Manual highlight packaging + separate reel exports verified."),
        D_ai_model_integration: dim("implemented_unverified", "ASR→scoreHighlights→reel packager gated; pasted-cue heuristic scoring available without ASR; embedding models not loaded."),
        E_successful_ai_inference: dim("blocked_approval", "Live ASR + automatic discovery blocked until ASR_PROVIDER_APPROVED + model/API."),
        F_output_quality_validation: dim("implemented_unverified", "Manual reel MP4s verified; auto-discovery quality untested live."),
        G_editing_export: dim("verified_working", "Per-reel cancel/retry/download."),
      },
      fullyComplete: false,
      openLimitations: ["Genuine AI long-video understanding / auto highlights require approved ASR (+ optional embedding model)"],
    },
    {
      modeId: "presentation-to-video",
      name: "Presentation-to-Video",
      dimensions: {
        A_ui: dim("verified_working", "PPTX import panel with skip reporting."),
        B_backend_db: dim("verified_working", "presentation-import API + slide still assets."),
        C_conventional_processing: dim("verified_working", "Embedded raster slides → timed scenes → FFmpeg."),
        D_ai_model_integration: dim("not_started", "AI narration/motion for slides not integrated."),
        E_successful_ai_inference: dim("blocked_dependency", "Depends on TTS + generative backends."),
        F_output_quality_validation: dim("implemented_unverified", "Import unit coverage; browser walkthrough still open."),
        G_editing_export: dim("verified_working", "Shared storyboard/export."),
      },
      fullyComplete: false,
      openLimitations: ["AI narration and slide motion remain open", "Text-only/vector slides still skip without LibreOffice rasterization"],
    },
    {
      modeId: "image-sequence-to-video",
      name: "Image Sequence-to-Video",
      dimensions: {
        A_ui: dim("verified_working", "Ordered still picker + seconds/frame builder."),
        B_backend_db: dim("verified_working", "buildImageSequenceScenes + project save."),
        C_conventional_processing: dim("verified_working", "Still sequence MP4 evidence (prior 10s acceptance)."),
        D_ai_model_integration: dim("not_started", "AI motion-between-frames not integrated."),
        E_successful_ai_inference: dim("blocked_hardware", "Needs I2V-class generative path."),
        F_output_quality_validation: dim("verified_working", "Conventional sequence MP4 inspected."),
        G_editing_export: dim("verified_working", "Shared edit/export."),
      },
      fullyComplete: false,
      openLimitations: ["AI interpolation between frames is an open generative requirement"],
    },
    {
      modeId: "product-image-marketing-video",
      name: "Product-image marketing video",
      dimensions: {
        A_ui: dim("verified_working", "Product name/value/CTA panel + multi-image picker in Video Studio."),
        B_backend_db: dim("verified_working", "buildProductImageMarketingScenes + project persistence."),
        C_conventional_processing: dim("verified_working", "Timed still storyboard with titles/captions/branding hooks; FFmpeg assembly — not AI product animation."),
        D_ai_model_integration: dim("not_started", "AI product animation / generative marketing motion not integrated."),
        E_successful_ai_inference: dim("blocked_approval", "No generative product-animation inference; awaits owned I2V-class path (L40 + weights) or approved adapter."),
        F_output_quality_validation: dim("implemented_unverified", "Conventional still scenes unit-covered; dedicated acceptance MP4 label optional."),
        G_editing_export: dim("verified_working", "Shared storyboard edit + conventional export."),
      },
      fullyComplete: false,
      openLimitations: [
        "Conventional product still storyboard ≠ AI product animation",
        "Generative product motion remains blocked pending approved inference",
      ],
    },
  ];

  return records.map((record) => ({
    ...record,
    fullyComplete: Object.values(record.dimensions).every((item) => item.status === "verified_working"),
  }));
}

export function describeModeCompletionDimensions() {
  return DIMENSION_LABELS;
}

export function summarizeModeCompletionGaps() {
  return getVideoModeCompletionMatrix().flatMap((mode) =>
    mode.openLimitations.map((limitation) => ({ modeId: mode.modeId, name: mode.name, limitation })),
  );
}
