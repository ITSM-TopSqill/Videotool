/**
 * Eight-category evaluation criteria matrix.
 * Each check is labeled: automated | human_reviewed | not_implemented | blocked_ai.
 */

import { listActiveVideoProductionCategories, type VideoProductionCategoryId } from "./production-categories";
import { getCategoryWorkflow } from "./category-workflows";

export type CriteriaImplementation =
  | "automated"
  | "human_reviewed"
  | "not_implemented"
  | "blocked_ai";

export type CategoryCriterion = {
  id: string;
  label: string;
  implementation: CriteriaImplementation;
  notes: string;
};

const SHARED_CRITERIA: CategoryCriterion[] = [
  { id: "tech-stream", label: "Video/audio stream integrity + hash", implementation: "automated", notes: "export-probe Layer A" },
  { id: "tech-geometry", label: "Resolution / aspect / fps / duration", implementation: "automated", notes: "ffprobe" },
  { id: "av-black-freeze", label: "Black frames / frozen frames", implementation: "automated", notes: "Layer B heuristics" },
  { id: "av-silence-clip", label: "Silence / clipping signals", implementation: "automated", notes: "Layer B heuristics" },
  { id: "av-sync", label: "A/V start delta when measurable", implementation: "automated", notes: "Not full lip-sync QC" },
  { id: "subtitle-timing", label: "Subtitle cue timing validity", implementation: "automated", notes: "Cue overlap/duration checks" },
  { id: "missing-media", label: "Missing media references", implementation: "automated", notes: "Project asset inventory" },
  { id: "visual-subject", label: "Subject / composition / lighting", implementation: "human_reviewed", notes: "Q-SUB/Q-CAM/Q-LIT" },
  { id: "visual-motion", label: "Meaningful motion judgment", implementation: "human_reviewed", notes: "Q-MOT — automated diff is informational only" },
];

const CATEGORY_CRITERIA: Record<string, CategoryCriterion[]> = {
  "cinematic-movie": [
    { id: "cine-continuity", label: "Cross-scene continuity", implementation: "human_reviewed", notes: "C-CONT" },
    { id: "cine-t2v", label: "Owned Wan T2V sample inspection", implementation: "blocked_ai", notes: "Requires live owned GPU generation" },
  ],
  "marketing-advertising": [
    { id: "mkt-hook", label: "Hook in first 1–3s", implementation: "human_reviewed", notes: "C-HOOK" },
    { id: "mkt-cta", label: "CTA readability", implementation: "human_reviewed", notes: "C-CTA" },
    { id: "mkt-brand", label: "Brand/logo safety", implementation: "human_reviewed", notes: "C-BRAND" },
    { id: "mkt-gen", label: "Generative ad creative quality", implementation: "blocked_ai", notes: "No live generative ad pipeline this session" },
  ],
  "social-creator": [
    { id: "soc-safe", label: "Vertical safe areas", implementation: "human_reviewed", notes: "C-SAFE" },
    { id: "soc-caption", label: "Caption legibility on device", implementation: "human_reviewed", notes: "Manual device check" },
    { id: "soc-trend", label: "Trend/audio discovery AI", implementation: "not_implemented", notes: "Deferred" },
  ],
  "podcasts-conversations": [
    { id: "pod-speech", label: "Speech intelligibility", implementation: "human_reviewed", notes: "C-SPEECH" },
    { id: "pod-speaker", label: "Speaker change clarity", implementation: "human_reviewed", notes: "C-SPEAKER" },
    { id: "pod-asr", label: "Production ASR/diarization", implementation: "blocked_ai", notes: "Fixture ASR only unless approved provider" },
  ],
  "interviews-presenters": [
    { id: "int-vo", label: "Presenter VO intelligibility", implementation: "human_reviewed", notes: "C-SPEECH" },
    { id: "int-lip", label: "Avatar lip-sync", implementation: "blocked_ai", notes: "Presenter/avatar adapters gated" },
    { id: "int-tts", label: "Production TTS voice", implementation: "blocked_ai", notes: "Fixture TTS unless approved" },
  ],
  "product-project-demos": [
    { id: "demo-ui", label: "Product/UI readability", implementation: "human_reviewed", notes: "C-PRODUCT" },
    { id: "demo-steps", label: "Step clarity in storyboard", implementation: "automated", notes: "Planner/demoStepSummary scaffold" },
  ],
  "documentary-educational": [
    { id: "doc-claims", label: "Claims honesty labeling", implementation: "human_reviewed", notes: "C-CLAIM" },
    { id: "doc-research", label: "Research analysis AI", implementation: "blocked_ai", notes: "Manual claims path only" },
  ],
  "custom-production": [
    { id: "custom-brief", label: "Custom requirements captured", implementation: "automated", notes: "categoryPanelSettings.customRequirements" },
    { id: "custom-ai", label: "Category-specific generative QA", implementation: "not_implemented", notes: "Depends on user-defined workflow" },
  ],
};

export type CategoryCriteriaMatrixItem = {
  categoryId: VideoProductionCategoryId | string;
  categoryName: string;
  criteria: CategoryCriterion[];
  counts: Record<CriteriaImplementation, number>;
  requiredCapabilities: string[];
  honesty: string;
};

export function buildCategoryCriteriaMatrix(): {
  builtAt: string;
  items: CategoryCriteriaMatrixItem[];
  honesty: string;
} {
  const items = listActiveVideoProductionCategories().map((category) => {
    const workflow = getCategoryWorkflow(category.id);
    const criteria = [
      ...SHARED_CRITERIA,
      ...(CATEGORY_CRITERIA[category.id] || []),
    ];
    const counts: Record<CriteriaImplementation, number> = {
      automated: 0,
      human_reviewed: 0,
      not_implemented: 0,
      blocked_ai: 0,
    };
    for (const criterion of criteria) counts[criterion.implementation] += 1;
    return {
      categoryId: category.id,
      categoryName: category.name,
      criteria,
      counts,
      requiredCapabilities: [...(workflow?.requiredCapabilityDomains || [])],
      honesty: "No category is QUALITY VERIFIED from this matrix alone. blocked_ai / human_reviewed items remain open until real media + inspection.",
    };
  });
  return {
    builtAt: new Date().toISOString(),
    items,
    honesty: "Eight-category criteria matrix — separates automated, human, not-implemented, and AI-blocked checks. Animation remains DEFERRED and is excluded from active counts.",
  };
}
