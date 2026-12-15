import { discoverVideoGenerationProvider, resolveConfiguredVideoGenerationStatus, describeVideoAdapterCatalog } from "./provider-registry";
import { listIndependentVideoModelCatalog } from "./model-catalog";
import { resolveSpeechCapabilityStatus } from "@/features/ai-speech/registry";
import { resolveAsrCapabilityStatus } from "@/features/ai-asr/registry";
import { resolvePresenterCapabilityStatus } from "@/features/ai-presenter/registry";
import { productionCategoryStatusSummary } from "@/features/video-studio/production-categories";
import { categoryWorkflowStatusSummary } from "@/features/video-studio/category-workflows";
import { describeProductionEngine } from "@/features/video-studio/production-engine";
import { VIDEO_CREATION_MODES } from "./modes";

export type EngineCapabilityRecord = {
  domain:
    | "text-to-video"
    | "image-to-video"
    | "video-to-video"
    | "animation"
    | "avatar"
    | "talking-head"
    | "tts"
    | "asr"
    | "lip-sync"
    | "dubbing"
    | "translation"
    | "video-enhancement"
    | "highlight-detection"
    | "research-analysis";
  label: string;
  adapterIds: string[];
  supportedInputs: string[];
  supportedOutputs: string[];
  modelVersions: string[];
  resolutionLimits: string;
  durationLimits: string;
  vramRequirements: string;
  cpuRamRequirements: string;
  languageSupport: string;
  commercialLicense: string;
  testedCapabilities: string;
  availability: "available" | "configured_unapproved" | "not_configured" | "blocked";
  estimatedCost: string;
  knownLimitations: string[];
};

/**
 * Central multi-engine capability registry (Part 6).
 * Records honesty — never invents live availability.
 */
export async function buildVideoEngineCapabilityRegistry(environment: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env) {
  const videoStatus = resolveConfiguredVideoGenerationStatus(environment);
  const provider = discoverVideoGenerationProvider(environment);
  const [speech, asr] = await Promise.all([
    resolveSpeechCapabilityStatus(environment),
    resolveAsrCapabilityStatus(environment),
  ]);
  const presenter = resolvePresenterCapabilityStatus(environment);
  const catalog = listIndependentVideoModelCatalog();
  const wan = catalog.find((item) => item.id === "wan-2.2-ti2v-5b");

  const videoAvailability: EngineCapabilityRecord["availability"] = provider
    ? videoStatus.configured
      ? "available"
      : "configured_unapproved"
    : "not_configured";

  const records: EngineCapabilityRecord[] = [
    {
      domain: "text-to-video",
      label: "Text-to-Video",
      adapterIds: provider ? [provider.id] : describeVideoAdapterCatalog().map((item) => item.id),
      supportedInputs: ["text prompt", "negative prompt", "camera/motion notes"],
      supportedOutputs: ["MP4 via owned worker or approved adapter"],
      modelVersions: provider?.id === "fal-minimax-h3-turbo" ? ["MiniMax H3 Max Turbo"] : wan ? [wan.label, wan.id] : ["unconfigured"],
      resolutionLimits: provider ? provider.capabilities.resolutions.join(", ") : wan?.supportedResolution || "unknown",
      durationLimits: provider ? `≤${provider.capabilities.maxDurationSeconds}s` : wan?.supportedDuration || "unknown",
      vramRequirements: wan?.requiredVramGb || "unknown",
      cpuRamRequirements: wan?.requiredRamGb || "unknown",
      languageSupport: "Prompt language open; quality not natively reviewed per locale",
      commercialLicense: wan?.license || "review required",
      testedCapabilities: wan?.testedQuality || "Not tested",
      availability: videoAvailability,
      estimatedCost: provider?.id === "fal-minimax-h3-turbo" ? "~₹1.40 per second; ~₹7 per 5 seconds before taxes/FX" : "Requires approved GPU host — no auto spend",
      knownLimitations: [
        "Professional quality not verified from A40 pilot alone",
        "Owned Wan TI2V-5B first bar ≤5s per clip",
      ],
    },
    {
      domain: "image-to-video",
      label: "Image-to-Video",
      adapterIds: provider ? [provider.id] : ["owned-wan-worker", "fal", "runway", "wan21"],
      supportedInputs: ["source still", "aligned motion prompt"],
      supportedOutputs: ["MP4"],
      modelVersions: provider?.id === "fal-minimax-h3-turbo" ? ["MiniMax H3 Max Turbo"] : wan ? [wan.id] : [],
      resolutionLimits: "HD first",
      durationLimits: provider ? `≤${provider.capabilities.maxDurationSeconds}s` : "≤5s owned Wan first bar",
      vramRequirements: wan?.requiredVramGb || "unknown",
      cpuRamRequirements: wan?.requiredRamGb || "unknown",
      languageSupport: "Prompt language open",
      commercialLicense: wan?.license || "review required",
      testedCapabilities: "A40 I2V executed (pilot placeholder + care-session real photo hashed); professional quality not verified; in-app E2E open",
      availability: videoAvailability,
      estimatedCost: provider?.id === "fal-minimax-h3-turbo" ? "~₹1.40 per second; ~₹7 per 5 seconds before taxes/FX" : "Requires approved GPU host — no auto spend",
      knownLimitations: ["Prefer real photographic stills for acceptance", "Prompt must match conditioning image"],
    },
    {
      domain: "video-to-video",
      label: "Video-to-Video / style transform",
      adapterIds: ["fal", "runway"],
      supportedInputs: ["source clip", "transform prompt"],
      supportedOutputs: ["transformed MP4"],
      modelVersions: [],
      resolutionLimits: "provider-dependent",
      durationLimits: "provider-dependent",
      vramRequirements: "cloud adapter or future owned V2V",
      cpuRamRequirements: "n/a for cloud adapters",
      languageSupport: "prompt language open",
      commercialLicense: "adapter-specific",
      testedCapabilities: "Not verified live",
      availability: "not_configured",
      estimatedCost: "Paid adapter or future owned host",
      knownLimitations: ["Not forced through Wan TI2V-5B"],
    },
    {
      domain: "animation",
      label: "Animation / cartoon engines",
      adapterIds: [],
      supportedInputs: ["script", "character refs", "style refs"],
      supportedOutputs: ["animated scenes"],
      modelVersions: [],
      resolutionLimits: "unset",
      durationLimits: "unset",
      vramRequirements: "high — model-dependent",
      cpuRamRequirements: "high — model-dependent",
      languageSupport: "open",
      commercialLicense: "candidate review required",
      testedCapabilities: "Not started as dedicated animation backend",
      availability: "not_configured",
      estimatedCost: "TBD after model selection",
      knownLimitations: ["Do not claim anime/cartoon parity from Wan photoreal TI2V alone"],
    },
    {
      domain: "avatar",
      label: "Avatar generation",
      adapterIds: presenter.providerId ? [presenter.providerId] : ["runway-avatar", "musetalk"],
      supportedInputs: ["script", "portrait", "voice"],
      supportedOutputs: ["talking-head video"],
      modelVersions: [],
      resolutionLimits: "provider-dependent",
      durationLimits: "provider-dependent",
      vramRequirements: "high for local MuseTalk",
      cpuRamRequirements: "high for local",
      languageSupport: "provider-dependent",
      commercialLicense: "provider-dependent",
      testedCapabilities: "No avatar video verified",
      availability: presenter.configured ? "available" : presenter.providerId ? "configured_unapproved" : "not_configured",
      estimatedCost: "Requires PRESENTER_PROVIDER_APPROVED",
      knownLimitations: [presenter.message],
    },
    {
      domain: "talking-head",
      label: "Talking-head / lip-sync",
      adapterIds: presenter.providerId ? [presenter.providerId] : [],
      supportedInputs: ["portrait", "audio"],
      supportedOutputs: ["lip-synced video"],
      modelVersions: [],
      resolutionLimits: "unset",
      durationLimits: "unset",
      vramRequirements: "high",
      cpuRamRequirements: "high",
      languageSupport: "must be tested per language — never from model card alone",
      commercialLicense: "review required",
      testedCapabilities: "Not verified",
      availability: presenter.configured ? "available" : "not_configured",
      estimatedCost: "TBD",
      knownLimitations: ["Voice cloning requires explicit consent"],
    },
    {
      domain: "tts",
      label: "Text-to-Speech",
      adapterIds: speech.providerId ? [speech.providerId] : [],
      supportedInputs: ["text", "voice id", "language"],
      supportedOutputs: ["audio"],
      modelVersions: [],
      resolutionLimits: "n/a",
      durationLimits: "character-limited per adapter",
      vramRequirements: "CPU/API or local TTS",
      cpuRamRequirements: "adapter-dependent",
      languageSupport: "adapter-dependent; native-speaker review required",
      commercialLicense: "adapter-dependent",
      testedCapabilities: speech.configured ? "Adapter approved; locale quality not natively reviewed" : "Not live",
      availability: speech.configured ? "available" : speech.providerId ? "configured_unapproved" : "not_configured",
      estimatedCost: "Requires SPEECH_PROVIDER_APPROVED",
      knownLimitations: [speech.message],
    },
    {
      domain: "asr",
      label: "Speech recognition",
      adapterIds: asr.providerId ? [asr.providerId] : [],
      supportedInputs: ["audio"],
      supportedOutputs: ["transcript", "cues"],
      modelVersions: [],
      resolutionLimits: "n/a",
      durationLimits: "adapter-dependent",
      vramRequirements: "CPU/API or local Whisper",
      cpuRamRequirements: "adapter-dependent",
      languageSupport: "adapter-dependent; native-speaker review required",
      commercialLicense: "adapter-dependent",
      testedCapabilities: "No live transcription verified",
      availability: asr.configured ? "available" : asr.providerId ? "configured_unapproved" : "not_configured",
      estimatedCost: "Requires ASR_PROVIDER_APPROVED",
      knownLimitations: [asr.message],
    },
    {
      domain: "lip-sync",
      label: "Lip-sync",
      adapterIds: [],
      supportedInputs: ["face video/portrait", "audio"],
      supportedOutputs: ["synced video"],
      modelVersions: [],
      resolutionLimits: "unset",
      durationLimits: "unset",
      vramRequirements: "high",
      cpuRamRequirements: "high",
      languageSupport: "must be tested per language",
      commercialLicense: "review required",
      testedCapabilities: "Not verified",
      availability: "not_configured",
      estimatedCost: "TBD",
      knownLimitations: ["Not claimed working"],
    },
    {
      domain: "dubbing",
      label: "Dubbing / translation audio",
      adapterIds: [],
      supportedInputs: ["source video/audio", "target language"],
      supportedOutputs: ["dubbed audio track"],
      modelVersions: [],
      resolutionLimits: "n/a",
      durationLimits: "unset",
      vramRequirements: "n/a–moderate",
      cpuRamRequirements: "moderate",
      languageSupport: "locale matrix in i18n plan — not advertised from model cards",
      commercialLicense: "review required",
      testedCapabilities: "Not started",
      availability: "not_configured",
      estimatedCost: "TBD",
      knownLimitations: ["Translation ≠ dubbing ≠ lip-sync"],
    },
    {
      domain: "translation",
      label: "Translation",
      adapterIds: [],
      supportedInputs: ["text", "subtitle cues"],
      supportedOutputs: ["translated text/cues"],
      modelVersions: [],
      resolutionLimits: "n/a",
      durationLimits: "n/a",
      vramRequirements: "n/a",
      cpuRamRequirements: "n/a",
      languageSupport: "see internationalization matrix",
      commercialLicense: "provider-dependent",
      testedCapabilities: "Not verified as product feature",
      availability: "not_configured",
      estimatedCost: "TBD",
      knownLimitations: ["Never advertise language support from a model card alone"],
    },
    {
      domain: "video-enhancement",
      label: "Enhancement / upscale / restore",
      adapterIds: ["ffmpeg-conventional"],
      supportedInputs: ["source clip"],
      supportedOutputs: ["enhanced MP4"],
      modelVersions: ["ffmpeg filters"],
      resolutionLimits: "project export settings",
      durationLimits: "source-bound",
      vramRequirements: "CPU/FFmpeg path available",
      cpuRamRequirements: "moderate",
      languageSupport: "n/a",
      commercialLicense: "FFmpeg licensing review for redistribution",
      testedCapabilities: "Conventional enhancement path exists; AI upscalers open",
      availability: "available",
      estimatedCost: "Local/server compute",
      knownLimitations: ["AI restoration backends not verified"],
    },
    {
      domain: "highlight-detection",
      label: "Automatic highlight discovery",
      adapterIds: asr.providerId ? [asr.providerId, "heuristic-transcript"] : ["heuristic-transcript"],
      supportedInputs: ["long video", "optional transcript cues"],
      supportedOutputs: ["reel ranges"],
      modelVersions: [],
      resolutionLimits: "source-bound",
      durationLimits: "source-bound",
      vramRequirements: "ASR-dependent",
      cpuRamRequirements: "moderate",
      languageSupport: "ASR-dependent",
      commercialLicense: "ASR adapter dependent",
      testedCapabilities: "Manual ranges verified; ASR auto-discovery blocked until approval",
      availability: asr.configured ? "configured_unapproved" : "not_configured",
      estimatedCost: "ASR usage when approved",
      knownLimitations: ["Heuristic pasted-transcript scoring is not ASR"],
    },
    {
      domain: "research-analysis",
      label: "Research / fact-checking",
      adapterIds: [],
      supportedInputs: ["brief", "claims"],
      supportedOutputs: ["structured research notes"],
      modelVersions: [],
      resolutionLimits: "n/a",
      durationLimits: "n/a",
      vramRequirements: "n/a",
      cpuRamRequirements: "n/a",
      languageSupport: "content-language dependent",
      commercialLicense: "provider-dependent",
      testedCapabilities: "Manual claims supported; automated research gated",
      availability: "not_configured",
      estimatedCost: "TBD",
      knownLimitations: ["Manual research origin remains available"],
    },
  ];

  return {
    modes: VIDEO_CREATION_MODES.map((mode) => mode.id),
    productionCategories: productionCategoryStatusSummary(),
    categoryWorkflows: categoryWorkflowStatusSummary(),
    productionEngine: describeProductionEngine(),
    engines: records,
    selectionPolicy: "Choose engines by workflow, actual capability, hardware, license, and cost. Never fake inference or availability. Wan TI2V-5B is one adapter — never a silent substitute for animation, avatar, or lip-sync.",
  };
}
