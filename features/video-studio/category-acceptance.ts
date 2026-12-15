/**
 * Repeatable eight-category acceptance workflow (no-cost / fixture-safe).
 * Tracks required capabilities and missing live adapters honestly.
 */

import { listActiveVideoProductionCategories } from "./production-categories";
import { getCategoryWorkflow } from "./category-workflows";
import { evaluateCategoryScorecard, summarizeScorecardByLayer, type ProbeEvidence } from "./quality-scorecards";
import { planVideoProduction } from "./production-planner";
import { assertGenerationJobAllowedForCategory } from "./job-capability-routing";
import { buildCategoryCriteriaMatrix, type CategoryCriterion } from "./category-criteria";
import type { VideoGenerationMode } from "@/features/ai-video/types";

export type CategoryAcceptanceItem = {
  categoryId: string;
  categoryName: string;
  plannerOk: boolean;
  routingSample: { mode: VideoGenerationMode; allowed: boolean; reason: string };
  requiredCapabilities: string[];
  optionalCapabilities: string[];
  missingLiveCapabilities: string[];
  scorecardStatus: string;
  layerSummary: ReturnType<typeof summarizeScorecardByLayer>;
  criteria: CategoryCriterion[];
  criteriaCounts: Record<"automated" | "human_reviewed" | "not_implemented" | "blocked_ai", number>;
  overall: "pass_scaffold" | "blocked_live" | "fail";
  notes: string[];
};

const LIVE_GATED = new Set([
  "text-to-video",
  "image-to-video",
  "video-to-video",
  "asr",
  "tts",
  "avatar",
  "lip-sync",
  "talking-head",
  "highlight-detection",
  "animation",
  "research-analysis",
]);

const ROUTING_MODE: Partial<Record<string, VideoGenerationMode>> = {
  "cinematic-movie": "TEXT_TO_VIDEO",
  "podcasts-conversations": "CLIP_TO_VIDEO",
  "interviews-presenters": "PRESENTATION_TO_VIDEO",
  "product-project-demos": "CLIP_TO_VIDEO",
  "marketing-advertising": "TEXT_TO_VIDEO",
  "documentary-educational": "CLIP_TO_VIDEO",
  "social-creator": "TEXT_TO_VIDEO",
  "custom-production": "TEXT_TO_VIDEO",
};

export async function runCategoryAcceptanceWorkflow(input?: {
  probeByCategory?: Partial<Record<string, ProbeEvidence>>;
}): Promise<{
  ranAt: string;
  activeCategoryCount: number;
  items: CategoryAcceptanceItem[];
  honesty: string;
}> {
  const items: CategoryAcceptanceItem[] = [];
  for (const category of listActiveVideoProductionCategories()) {
    const workflow = getCategoryWorkflow(category.id);
    const notes: string[] = [];
    let plannerOk = false;
    try {
      const plan = await planVideoProduction({
        description: `${category.name} acceptance scaffold: short professional sample for ${category.subtypes[0] || "general"}.`,
        preferredCategoryId: category.id,
        language: "English",
        targetDurationSeconds: 30,
      });
      plannerOk = plan.productionType === category.id && plan.storyboard.length >= 3;
      if (!plannerOk) notes.push("Planner returned unexpected category or too few scenes.");
    } catch (error) {
      notes.push(error instanceof Error ? error.message : "Planner failed.");
    }

    const mode = ROUTING_MODE[category.id] || "CLIP_TO_VIDEO";
    const routing = assertGenerationJobAllowedForCategory({
      productionCategoryId: category.id,
      mode,
      prompt: `Acceptance routing sample for ${category.name}`,
    });

    const required = [...(workflow?.requiredCapabilityDomains || [])];
    const optional = [...(workflow?.optionalCapabilityDomains || [])];
    const missingLiveCapabilities = [...required, ...optional].filter((domain) => LIVE_GATED.has(domain));

    const scorecard = evaluateCategoryScorecard({
      categoryId: category.id,
      categoryName: category.name,
      probe: input?.probeByCategory?.[category.id] || {},
    });
    const matrix = buildCategoryCriteriaMatrix().items.find((item) => item.categoryId === category.id);

    const overall: CategoryAcceptanceItem["overall"] =
      !plannerOk || !routing.allowed
        ? "fail"
        : missingLiveCapabilities.length
          ? "blocked_live"
          : scorecard.status === "quality_verified"
            ? "pass_scaffold"
            : "blocked_live";

    if (missingLiveCapabilities.length) {
      notes.push(`Live capabilities not verified in this environment: ${missingLiveCapabilities.join(", ")}`);
    }
    notes.push(scorecard.summary);
    if (matrix) {
      notes.push(
        `Criteria: automated=${matrix.counts.automated}, human=${matrix.counts.human_reviewed}, not_implemented=${matrix.counts.not_implemented}, blocked_ai=${matrix.counts.blocked_ai}`,
      );
    }

    items.push({
      categoryId: category.id,
      categoryName: category.name,
      plannerOk,
      routingSample: { mode, allowed: routing.allowed, reason: routing.reason },
      requiredCapabilities: required,
      optionalCapabilities: optional,
      missingLiveCapabilities,
      scorecardStatus: scorecard.status,
      layerSummary: summarizeScorecardByLayer(scorecard.gates),
      criteria: matrix?.criteria || [],
      criteriaCounts: matrix?.counts || { automated: 0, human_reviewed: 0, not_implemented: 0, blocked_ai: 0 },
      overall,
      notes,
    });
  }

  return {
    ranAt: new Date().toISOString(),
    activeCategoryCount: items.length,
    items,
    criteriaMatrix: buildCategoryCriteriaMatrix(),
    honesty: "Scaffold/fixture acceptance only. No category is Quality Verified without genuine AI media + human visual review against category scorecards.",
  };
}
