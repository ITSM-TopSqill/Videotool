/**
 * Enforce category ↔ capability routing at generation job submission (no silent unsupported routes).
 */

import type { VideoGenerationMode } from "@/features/ai-video/types";
import { getVideoProductionCategory } from "./production-categories";
import {
  type CapabilityDomain,
  type EngineCapabilitySnapshot,
  getProductionWorkflow,
  resolveCapabilityRoute,
  validateCustomWorkflowRequirements,
} from "./production-engine";
import { getCategoryWorkflow } from "./category-workflows";

const MODE_TO_DOMAIN: Partial<Record<VideoGenerationMode, CapabilityDomain>> = {
  TEXT_TO_VIDEO: "text-to-video",
  IMAGE_TO_VIDEO: "image-to-video",
  VIDEO_TO_VIDEO: "video-to-video",
  VIDEO_ENHANCEMENT: "video-enhancement",
  LONG_VIDEO_REPURPOSING: "highlight-detection",
  CLIP_TO_VIDEO: "ffmpeg-conventional",
  PRESENTATION_TO_VIDEO: "ffmpeg-conventional",
  PRODUCT_IMAGE_TO_MARKETING_VIDEO: "image-to-video",
  IMAGE_SEQUENCE_TO_VIDEO: "ffmpeg-conventional",
};

const MODE_TO_CREATION_ID: Partial<Record<VideoGenerationMode, string>> = {
  TEXT_TO_VIDEO: "text-to-video",
  IMAGE_TO_VIDEO: "image-to-video",
  VIDEO_TO_VIDEO: "video-to-video",
  CLIP_TO_VIDEO: "clip-to-video",
  VIDEO_ENHANCEMENT: "video-enhancement",
  LONG_VIDEO_REPURPOSING: "long-video-repurposing",
  PRESENTATION_TO_VIDEO: "presentation-to-video",
  PRODUCT_IMAGE_TO_MARKETING_VIDEO: "product-image-marketing-video",
  IMAGE_SEQUENCE_TO_VIDEO: "image-sequence-to-video",
};

export function generationModeToCapabilityDomain(mode: VideoGenerationMode): CapabilityDomain {
  return MODE_TO_DOMAIN[mode] || "ffmpeg-conventional";
}

/** Consent gate for presenter/avatar/lip-sync domains (callable for tests and future mode mappings). */
export function requireLikenessConsentForDomain(
  domain: CapabilityDomain,
  likenessConsentGranted?: boolean,
): { allowed: boolean; reason: string } {
  if (domain === "avatar" || domain === "lip-sync" || domain === "talking-head") {
    if (!likenessConsentGranted) {
      return {
        allowed: false,
        reason: "Likeness/voice consent must be granted on the project before presenter, avatar, or lip-sync jobs.",
      };
    }
  }
  return { allowed: true, reason: "Consent not required for this capability domain." };
}

export function resolveProductionCategoryId(raw: string | null | undefined, videoTypeName?: string): string {
  const direct = (raw || "").trim();
  if (direct && getVideoProductionCategory(direct)) return direct;
  if (videoTypeName) {
    const match = getVideoProductionCategory(
      // try id-like
      videoTypeName,
    );
    if (match) return match.id;
    const byName = [
      "cinematic-movie",
      "animation-cartoons",
      "podcasts-conversations",
      "interviews-presenters",
      "product-project-demos",
      "marketing-advertising",
      "documentary-educational",
      "social-creator",
      "custom-production",
    ].map((id) => getVideoProductionCategory(id)!).find((category) => category.name === videoTypeName || videoTypeName.includes(category.name));
    if (byName) return byName.id;
  }
  return "custom-production";
}

export type JobRoutingDecision = {
  categoryId: string;
  domain: CapabilityDomain;
  allowed: boolean;
  reason: string;
  deferred: boolean;
};

/**
 * Validate that a generation job is allowed for the project's production category.
 * Uses availability snapshots when provided; otherwise treats generative domains as not_configured
 * (conventional ffmpeg domains remain allowed).
 */
export function assertGenerationJobAllowedForCategory(input: {
  productionCategoryId: string | null | undefined;
  videoType?: string;
  mode: VideoGenerationMode;
  prompt?: string;
  claimedCapabilities?: string[];
  capabilities?: EngineCapabilitySnapshot[];
  likenessConsentGranted?: boolean;
}): JobRoutingDecision {
  const categoryId = resolveProductionCategoryId(input.productionCategoryId, input.videoType);
  const category = getVideoProductionCategory(categoryId);
  const workflow = getCategoryWorkflow(categoryId) || getProductionWorkflow(categoryId);
  const deferred = category?.status === "deferred" || workflow?.implementationStatus === "deferred";
  const domain = generationModeToCapabilityDomain(input.mode);
  const creationModeId = MODE_TO_CREATION_ID[input.mode];

  if (deferred && domain !== "ffmpeg-conventional") {
    return {
      categoryId,
      domain,
      allowed: false,
      deferred: true,
      reason: `${category?.name || categoryId} is DEFERRED. Generative jobs for this category are not accepted.`,
    };
  }

  if (creationModeId) {
    const validation = validateCustomWorkflowRequirements({
      categoryId,
      modeIds: [creationModeId],
      description: input.prompt || "generation request",
      claimedCapabilities: input.claimedCapabilities,
    });
    if (!validation.ok) {
      return {
        categoryId,
        domain,
        allowed: false,
        deferred: false,
        reason: validation.errors.join(" "),
      };
    }
  }

  const consentCheck = requireLikenessConsentForDomain(domain, input.likenessConsentGranted);
  if (!consentCheck.allowed) {
    return {
      categoryId,
      domain,
      allowed: false,
      deferred: false,
      reason: consentCheck.reason,
    };
  }

  const caps: EngineCapabilitySnapshot[] = input.capabilities || [
    { domain: "ffmpeg-conventional", availability: "available" },
    { domain: "text-to-video", availability: "not_configured" },
    { domain: "image-to-video", availability: "not_configured" },
    { domain: "video-to-video", availability: "not_configured" },
    { domain: "video-enhancement", availability: "available" },
    { domain: "highlight-detection", availability: "not_configured" },
  ];

  // PRODUCT_IMAGE_TO_MARKETING_VIDEO maps to image-to-video domain for routing policy,
  // but conventional assembly remains allowed when generative I2V is unavailable —
  // job create path still gates live providers separately. For category surface checks,
  // allow if either image-to-video OR ffmpeg-conventional is permitted by workflow.
  if (input.mode === "PRODUCT_IMAGE_TO_MARKETING_VIDEO" || input.mode === "CLIP_TO_VIDEO" || input.mode === "PRESENTATION_TO_VIDEO" || input.mode === "IMAGE_SEQUENCE_TO_VIDEO") {
    const ffmpeg = resolveCapabilityRoute(categoryId, "ffmpeg-conventional", caps);
    if (ffmpeg.allowed) {
      return { categoryId, domain: "ffmpeg-conventional", allowed: true, deferred: false, reason: ffmpeg.reason };
    }
  }

  const decision = resolveCapabilityRoute(categoryId, domain, caps);
  if (!decision.allowed && decision.fallbackDomain === "ffmpeg-conventional") {
    // Generative domain not available — still allow queueing WAITING_FOR_PROVIDER only when
    // the mode is a generative one the category lists; otherwise reject.
    const optionalOk = workflow?.optionalCapabilityDomains.includes(domain) || workflow?.requiredCapabilityDomains.includes(domain);
    if (optionalOk && (domain === "text-to-video" || domain === "image-to-video" || domain === "video-to-video")) {
      return {
        categoryId,
        domain,
        allowed: true,
        deferred: false,
        reason: `${decision.reason} Job may be queued as waiting-for-provider; live inference still requires approval.`,
      };
    }
  }

  return {
    categoryId,
    domain,
    allowed: decision.allowed,
    deferred: false,
    reason: decision.reason,
  };
}
