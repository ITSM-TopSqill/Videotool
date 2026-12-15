/**
 * Shared Video Production Engine — single orchestration surface for nine category workflows.
 * Does not provision GPUs, invent model results, or claim quality verification.
 */

import { VIDEO_CREATION_MODES, type VideoCreationMode } from "@/features/ai-video/modes";
import {
  type CapabilityDomain,
  type CategoryImplementationStatus,
  type CategoryWorkflowSpec,
  categoryWorkflowStatusSummary,
  getCategoryWorkflow,
  listCategoryWorkflows,
} from "./category-workflows";
import { listActiveVideoProductionCategories, listVideoProductionCategories, type VideoProductionCategoryId } from "./production-categories";

export type CapabilityAvailability = "available" | "configured_unapproved" | "not_configured" | "blocked";

export type EngineCapabilitySnapshot = {
  domain: CapabilityDomain;
  availability: CapabilityAvailability;
};

export type CapabilityRouteDecision = {
  categoryId: VideoProductionCategoryId;
  requestedDomain: CapabilityDomain;
  allowed: boolean;
  reason: string;
  fallbackDomain?: CapabilityDomain;
};

export type CustomWorkflowValidation = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  normalizedModeIds: VideoCreationMode[];
};

const MODE_IDS = new Set(VIDEO_CREATION_MODES.map((mode) => mode.id));

export function describeProductionEngine() {
  return {
    name: "Universal AI Studio Video Production Engine",
    architecture: "one-shared-engine-nine-workflows",
    categories: listVideoProductionCategories().map((category) => category.id),
    activeCategories: listActiveVideoProductionCategories().map((category) => category.id),
    deferredCategories: listVideoProductionCategories()
      .filter((category) => category.status === "deferred")
      .map((category) => category.id),
    workflows: categoryWorkflowStatusSummary(),
    rules: [
      "Route jobs only to compatible verified adapters",
      "Wan 2.2 TI2V-5B is one model adapter, not a universal substitute",
      "Never fabricate generation progress or quality claims",
      "Custom workflows are validated, not silently accepted",
      "Animation and cartoons are DEFERRED from professional completion",
      "No GPU spend without authorization checks outside this module",
    ],
  };
}

export function getProductionWorkflow(categoryId: string): CategoryWorkflowSpec | null {
  return getCategoryWorkflow(categoryId);
}

export function mapCategoryToModes(categoryId: string): VideoCreationMode[] {
  const workflow = getCategoryWorkflow(categoryId);
  if (!workflow) return [];
  return [...workflow.allowedModes];
}

export function resolveCapabilityRoute(
  categoryId: string,
  requestedDomain: CapabilityDomain,
  capabilities: EngineCapabilitySnapshot[],
): CapabilityRouteDecision {
  const workflow = getCategoryWorkflow(categoryId);
  if (!workflow) {
    return {
      categoryId: "custom-production",
      requestedDomain,
      allowed: false,
      reason: `Unknown production category: ${categoryId}`,
    };
  }

  if (workflow.forbiddenSubstitutions.includes(requestedDomain) && requestedDomain !== "ffmpeg-conventional") {
    const snap = capabilities.find((item) => item.domain === requestedDomain);
    if (!snap || snap.availability !== "available") {
      return {
        categoryId: workflow.categoryId,
        requestedDomain,
        allowed: false,
        reason: `${requestedDomain} is required as a dedicated capability for ${workflow.name} and is not available; Wan/generic video must not silently substitute.`,
        fallbackDomain: "ffmpeg-conventional",
      };
    }
  }

  const permitted = new Set<CapabilityDomain>([
    ...workflow.requiredCapabilityDomains,
    ...workflow.optionalCapabilityDomains,
    "ffmpeg-conventional",
  ]);
  if (!permitted.has(requestedDomain)) {
    return {
      categoryId: workflow.categoryId,
      requestedDomain,
      allowed: false,
      reason: `${requestedDomain} is not part of the ${workflow.name} workflow surface.`,
      fallbackDomain: "ffmpeg-conventional",
    };
  }

  if (requestedDomain === "ffmpeg-conventional") {
    return {
      categoryId: workflow.categoryId,
      requestedDomain,
      allowed: true,
      reason: "Conventional FFmpeg assembly is always part of the shared engine.",
    };
  }

  const snap = capabilities.find((item) => item.domain === requestedDomain);
  if (!snap) {
    return {
      categoryId: workflow.categoryId,
      requestedDomain,
      allowed: false,
      reason: `No capability registry entry for ${requestedDomain}.`,
      fallbackDomain: "ffmpeg-conventional",
    };
  }
  if (snap.availability !== "available") {
    return {
      categoryId: workflow.categoryId,
      requestedDomain,
      allowed: false,
      reason: `${requestedDomain} availability is ${snap.availability}; refusing route.`,
      fallbackDomain: "ffmpeg-conventional",
    };
  }

  return {
    categoryId: workflow.categoryId,
    requestedDomain,
    allowed: true,
    reason: `${requestedDomain} is allowed for ${workflow.name} and marked available.`,
  };
}

/**
 * Validate a custom (or category-constrained) production request.
 * Rejects unsupported modes and silent animation/avatar/lip-sync claims.
 */
export function validateCustomWorkflowRequirements(input: {
  categoryId?: string;
  modeIds?: string[];
  claimedCapabilities?: string[];
  description?: string;
}): CustomWorkflowValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const categoryId = (input.categoryId || "custom-production") as string;
  const workflow = getCategoryWorkflow(categoryId) || getCategoryWorkflow("custom-production")!;

  const normalizedModeIds: VideoCreationMode[] = [];
  for (const modeId of input.modeIds || []) {
    if (!MODE_IDS.has(modeId as VideoCreationMode)) {
      errors.push(`Unsupported creation mode: ${modeId}`);
      continue;
    }
    if (!workflow.allowedModes.includes(modeId as VideoCreationMode)) {
      errors.push(`Mode ${modeId} is not allowed for ${workflow.name}.`);
      continue;
    }
    normalizedModeIds.push(modeId as VideoCreationMode);
  }

  const claimed = (input.claimedCapabilities || []).map((item) => item.trim().toLowerCase()).filter(Boolean);
  for (const claim of claimed) {
    if (claim.includes("dedicated animation") || claim === "animation-pipeline") {
      errors.push("Dedicated animation pipeline is not configured; do not claim ordinary video generation as animation.");
    }
    if (claim.includes("browser automation") || claim.includes("auto screen record")) {
      errors.push("Browser automation / automatic screen recording is not implemented; upload screen captures instead.");
    }
    if (claim.includes("researched fact") || claim.includes("verified fact")) {
      errors.push("Generated or unverified statements must not be labeled as researched fact.");
    }
    if (claim.includes("lip-sync") || claim.includes("avatar replica") || claim.includes("voice clone")) {
      warnings.push("Likeness/voice replication requires consent and an approved adapter before jobs can run.");
    }
  }

  if (categoryId === "custom-production" && (!input.description || input.description.trim().length < 12)) {
    errors.push("Custom production requires a short description of the intended workflow.");
  }

  if (workflow.implementationStatus === "blocked_external" && workflow.blockedReason) {
    warnings.push(workflow.blockedReason);
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    normalizedModeIds,
  };
}

export function assertCategoryCoverage(): { ok: boolean; missing: string[] } {
  const workflowIds = new Set(listCategoryWorkflows().map((item) => item.categoryId));
  const missing = listVideoProductionCategories()
    .map((category) => category.id)
    .filter((id) => !workflowIds.has(id));
  return { ok: missing.length === 0, missing };
}

export function summarizeCategoryStatuses(): Record<CategoryImplementationStatus, string[]> {
  const summary: Record<CategoryImplementationStatus, string[]> = {
    not_started: [],
    in_development: [],
    implemented_unverified: [],
    verified_working: [],
    quality_verified: [],
    blocked_external: [],
    deferred: [],
  };
  for (const workflow of listCategoryWorkflows()) {
    summary[workflow.implementationStatus].push(workflow.categoryId);
  }
  return summary;
}
