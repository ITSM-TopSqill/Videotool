/**
 * Layer C human quality assessment — submit/approve/reject with evidence.
 * Never invents visual scores. Fixture media can never become Quality Verified.
 */

import type { ProbeEvidence } from "./quality-scorecards";
import { evaluateCategoryScorecard, summarizeScorecardByLayer, type CategoryScorecard } from "./quality-scorecards";
import type { ExportProbeRecord } from "./export-probe";

export type ChecklistGateResult = "pass" | "fail" | "not_evaluated";

export type LayerCChecklistItem = {
  gateId: string;
  label: string;
  required: boolean;
  result: ChecklistGateResult;
};

export type LayerCHumanInput = {
  subjectIdentifiable?: boolean;
  meaningfulMotion?: boolean;
  cameraNatural?: boolean;
  temporalStable?: boolean;
  lightingCoherent?: boolean;
  continuityAcrossScenes?: boolean;
  hookInFirstSeconds?: boolean;
  ctaReadable?: boolean;
  brandSafe?: boolean;
  speechIntelligible?: boolean;
  speakerSeparationClear?: boolean;
  lipSyncAcceptable?: boolean | null;
  productReadable?: boolean;
  claimsHonestlyLabeled?: boolean;
  verticalSafeAreas?: boolean;
  reviewerNotes?: string;
  reviewedBy?: string;
  reviewedAt?: string;
};

export type LayerCReviewDecision = "approve" | "reject" | "incomplete";

export type LayerCPersistedReview = {
  version: 1;
  sampleId: string;
  categoryId: string;
  mediaKind: LayerCReviewPacket["mediaKind"];
  /** Exact export/sample hash this review is bound to. */
  exportSha256: string;
  exportAssetId: string | null;
  checklist: LayerCChecklistItem[];
  decision: LayerCReviewDecision;
  evidenceNotes: string;
  reviewedBy: string;
  reviewedAt: string;
  qualityVerified: boolean;
  invalidated: boolean;
  invalidateReason: string | null;
};

export type LayerCReviewPacket = {
  sampleId: string;
  categoryId: string;
  mediaPath: string;
  mediaKind: "owned-wan-t2v" | "owned-wan-i2v" | "conventional-ffmpeg" | "fixture-lavfi" | "other";
  provenance: {
    checkpointId?: string;
    seed?: number | null;
    attentionBackend?: string;
    sha256?: string;
    honesty: string;
  };
  layerA: ExportProbeRecord["layers"]["A_technical"] | null;
  layerB: ExportProbeRecord["layers"]["B_av_signals"] | null;
  humanChecklist: LayerCChecklistItem[];
  humanInput: LayerCHumanInput | null;
  persistedReview: LayerCPersistedReview | null;
  scorecard: CategoryScorecard | null;
  layerSummary: ReturnType<typeof summarizeScorecardByLayer> | null;
  qualityVerified: boolean;
  honesty: string;
};

export const LAYER_C_HUMAN_GATES: Array<{ gateId: string; label: string; required: boolean }> = [
  { gateId: "Q-SUB", label: "Subject identifiable", required: true },
  { gateId: "Q-MOT", label: "Meaningful motion", required: true },
  { gateId: "Q-CAM", label: "Natural camera / no random warp", required: true },
  { gateId: "Q-TMP", label: "Temporal stability", required: true },
  { gateId: "Q-LIT", label: "Coherent lighting/composition", required: true },
];

const GATE_TO_PROBE: Record<string, keyof LayerCHumanInput> = {
  "Q-SUB": "subjectIdentifiable",
  "Q-MOT": "meaningfulMotion",
  "Q-CAM": "cameraNatural",
  "Q-TMP": "temporalStable",
  "Q-LIT": "lightingCoherent",
};

export function defaultLayerCChecklist(): LayerCChecklistItem[] {
  return LAYER_C_HUMAN_GATES.map((gate) => ({
    ...gate,
    result: "not_evaluated" as const,
  }));
}

export function checklistFromHumanBooleans(input: LayerCHumanInput | null | undefined): LayerCChecklistItem[] {
  return LAYER_C_HUMAN_GATES.map((gate) => {
    const key = GATE_TO_PROBE[gate.gateId];
    const value = key ? input?.[key] : undefined;
    let result: ChecklistGateResult = "not_evaluated";
    if (value === true) result = "pass";
    else if (value === false) result = "fail";
    return { ...gate, result };
  });
}

export function humanInputFromChecklist(checklist: LayerCChecklistItem[]): LayerCHumanInput {
  const input: LayerCHumanInput = {};
  for (const item of checklist) {
    const key = GATE_TO_PROBE[item.gateId];
    if (!key) continue;
    if (item.result === "pass") (input as Record<string, unknown>)[key] = true;
    else if (item.result === "fail") (input as Record<string, unknown>)[key] = false;
  }
  return input;
}

export function validateChecklistItems(raw: unknown): LayerCChecklistItem[] {
  if (!Array.isArray(raw) || raw.length < 1) throw new Error("Layer C checklist is required.");
  const byId = new Map<string, ChecklistGateResult>();
  for (const item of raw) {
    if (typeof item !== "object" || item === null) throw new Error("Invalid checklist item.");
    const row = item as Record<string, unknown>;
    const gateId = typeof row.gateId === "string" ? row.gateId : "";
    const result = row.result;
    if (!LAYER_C_HUMAN_GATES.some((gate) => gate.gateId === gateId)) {
      throw new Error(`Unknown Layer C gate: ${gateId}`);
    }
    if (result !== "pass" && result !== "fail" && result !== "not_evaluated") {
      throw new Error(`Gate ${gateId} result must be pass, fail, or not_evaluated.`);
    }
    byId.set(gateId, result);
  }
  return LAYER_C_HUMAN_GATES.map((gate) => ({
    ...gate,
    result: byId.get(gate.gateId) || "not_evaluated",
  }));
}

/**
 * Decide Quality Verified eligibility from checklist + reviewer evidence.
 * Never auto-approves. Fixture media always ineligible.
 */
export function evaluateLayerCDecision(input: {
  mediaKind: LayerCReviewPacket["mediaKind"];
  checklist: LayerCChecklistItem[];
  evidenceNotes: string;
  reviewedBy: string;
  exportSha256: string;
  currentExportSha256: string;
  requestedDecision: LayerCReviewDecision;
}): {
  decision: LayerCReviewDecision;
  qualityVerified: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (input.mediaKind === "fixture-lavfi") {
    reasons.push("Fixture/lavfi media is permanently ineligible for Quality Verified.");
    return { decision: "reject", qualityVerified: false, reasons };
  }
  if (!input.exportSha256 || input.exportSha256.length !== 64) {
    reasons.push("Export SHA-256 is missing or invalid.");
    return { decision: "incomplete", qualityVerified: false, reasons };
  }
  if (input.exportSha256.toLowerCase() !== input.currentExportSha256.toLowerCase()) {
    reasons.push("Review hash does not match the current export hash — evidence is stale.");
    return { decision: "incomplete", qualityVerified: false, reasons };
  }
  const reviewer = input.reviewedBy.trim();
  if (reviewer.length < 2) {
    reasons.push("Reviewer identity is required.");
    return { decision: "incomplete", qualityVerified: false, reasons };
  }
  const notes = input.evidenceNotes.trim();
  if (notes.length < 12) {
    reasons.push("Review evidence notes must be at least 12 characters.");
    return { decision: "incomplete", qualityVerified: false, reasons };
  }

  const required = input.checklist.filter((item) => item.required);
  const anyFail = required.some((item) => item.result === "fail");
  const anyMissing = required.some((item) => item.result === "not_evaluated");
  const allPass = required.every((item) => item.result === "pass");

  if (anyFail) {
    reasons.push(`Failed gates: ${required.filter((item) => item.result === "fail").map((item) => item.gateId).join(", ")}`);
    return { decision: "reject", qualityVerified: false, reasons };
  }
  if (anyMissing) {
    reasons.push(`Incomplete gates: ${required.filter((item) => item.result === "not_evaluated").map((item) => item.gateId).join(", ")}`);
    return { decision: "incomplete", qualityVerified: false, reasons };
  }
  if (input.requestedDecision === "reject") {
    reasons.push("Reviewer explicitly rejected the sample.");
    return { decision: "reject", qualityVerified: false, reasons };
  }
  if (input.requestedDecision === "incomplete") {
    reasons.push("Reviewer marked the review incomplete.");
    return { decision: "incomplete", qualityVerified: false, reasons };
  }
  if (input.requestedDecision === "approve" && allPass) {
    return {
      decision: "approve",
      qualityVerified: true,
      reasons: ["All required Layer C gates passed with reviewer identity and evidence notes."],
    };
  }
  reasons.push("Approval requires an explicit approve decision and all required gates to pass.");
  return { decision: "incomplete", qualityVerified: false, reasons };
}

export function submitLayerCReview(input: {
  sampleId: string;
  categoryId: string;
  mediaKind: LayerCReviewPacket["mediaKind"];
  exportSha256: string;
  currentExportSha256: string;
  exportAssetId?: string | null;
  checklist: LayerCChecklistItem[];
  evidenceNotes: string;
  reviewedBy: string;
  requestedDecision: LayerCReviewDecision;
  reviewedAt?: string;
}): LayerCPersistedReview {
  const checklist = validateChecklistItems(input.checklist);
  const evaluated = evaluateLayerCDecision({
    mediaKind: input.mediaKind,
    checklist,
    evidenceNotes: input.evidenceNotes,
    reviewedBy: input.reviewedBy,
    exportSha256: input.exportSha256,
    currentExportSha256: input.currentExportSha256,
    requestedDecision: input.requestedDecision,
  });
  return {
    version: 1,
    sampleId: input.sampleId,
    categoryId: input.categoryId,
    mediaKind: input.mediaKind,
    exportSha256: input.exportSha256.toLowerCase(),
    exportAssetId: input.exportAssetId || null,
    checklist,
    decision: evaluated.decision,
    evidenceNotes: input.evidenceNotes.trim().slice(0, 4000),
    reviewedBy: input.reviewedBy.trim().slice(0, 120),
    reviewedAt: input.reviewedAt || new Date().toISOString(),
    qualityVerified: evaluated.qualityVerified,
    invalidated: false,
    invalidateReason: null,
  };
}

/** When export bytes change, prior verification must not remain active. */
export function invalidateReviewForHashChange(
  review: LayerCPersistedReview,
  currentExportSha256: string,
): LayerCPersistedReview {
  if (review.exportSha256.toLowerCase() === currentExportSha256.toLowerCase() && !review.invalidated) {
    return review;
  }
  return {
    ...review,
    qualityVerified: false,
    invalidated: true,
    invalidateReason: `Export hash changed from ${review.exportSha256.slice(0, 12)}… to ${currentExportSha256.slice(0, 12)}… — re-review required.`,
    decision: review.decision === "approve" ? "incomplete" : review.decision,
  };
}

export function buildLayerCReviewPacket(input: {
  sampleId: string;
  categoryId: string;
  categoryName?: string;
  mediaPath: string;
  mediaKind: LayerCReviewPacket["mediaKind"];
  exportProbe?: ExportProbeRecord | null;
  probeExtras?: ProbeEvidence;
  humanInput?: LayerCHumanInput | null;
  checklist?: LayerCChecklistItem[] | null;
  persistedReview?: LayerCPersistedReview | null;
}): LayerCReviewPacket {
  const checklist = input.checklist?.length
    ? validateChecklistItems(input.checklist)
    : input.persistedReview
      ? input.persistedReview.checklist
      : input.humanInput
        ? checklistFromHumanBooleans(input.humanInput)
        : defaultLayerCChecklist();
  const humanInput = {
    ...humanInputFromChecklist(checklist),
    ...(input.humanInput || {}),
    ...(input.persistedReview
      ? {
        reviewedBy: input.persistedReview.reviewedBy,
        reviewedAt: input.persistedReview.reviewedAt,
        reviewerNotes: input.persistedReview.evidenceNotes,
      }
      : {}),
  };
  const probe: ProbeEvidence = {
    ...(input.exportProbe?.probe || {}),
    ...(input.probeExtras || {}),
    subjectIdentifiable: humanInput.subjectIdentifiable,
    meaningfulMotion: humanInput.meaningfulMotion,
    cameraNatural: humanInput.cameraNatural,
    temporalStable: humanInput.temporalStable,
    lightingCoherent: humanInput.lightingCoherent,
    continuityAcrossScenes: humanInput.continuityAcrossScenes,
    hookInFirstSeconds: humanInput.hookInFirstSeconds,
    ctaReadable: humanInput.ctaReadable,
    brandSafe: humanInput.brandSafe,
    speechIntelligible: humanInput.speechIntelligible,
    speakerSeparationClear: humanInput.speakerSeparationClear,
    lipSyncAcceptable: humanInput.lipSyncAcceptable,
    productReadable: humanInput.productReadable,
    claimsHonestlyLabeled: humanInput.claimsHonestlyLabeled,
    verticalSafeAreas: humanInput.verticalSafeAreas,
  };

  const scorecard = evaluateCategoryScorecard({
    categoryId: input.categoryId,
    categoryName: input.categoryName,
    probe,
  });

  const fixtureBlocked = input.mediaKind === "fixture-lavfi";
  const persisted = input.persistedReview
    ? invalidateReviewForHashChange(
      input.persistedReview,
      (input.exportProbe?.sha256 || input.probeExtras?.sha256 || input.persistedReview.exportSha256),
    )
    : null;
  const qualityVerified = Boolean(
    !fixtureBlocked
    && persisted
    && !persisted.invalidated
    && persisted.qualityVerified
    && persisted.decision === "approve",
  );

  return {
    sampleId: input.sampleId,
    categoryId: input.categoryId,
    mediaPath: input.mediaPath,
    mediaKind: input.mediaKind,
    provenance: {
      checkpointId: probe.checkpointId,
      seed: probe.seed,
      attentionBackend: probe.attentionBackend,
      sha256: probe.sha256 || input.exportProbe?.sha256,
      honesty: fixtureBlocked
        ? "Fixture/lavfi media — Layer C review packet for tooling only; never Quality Verified."
        : "Owned generative sample packet. Quality Verified only after human Layer C gates with evidence.",
    },
    layerA: input.exportProbe?.layers.A_technical || null,
    layerB: input.exportProbe?.layers.B_av_signals || null,
    humanChecklist: checklist,
    humanInput,
    persistedReview: persisted,
    scorecard: fixtureBlocked
      ? { ...scorecard, status: "implemented_unverified", summary: "Fixture media blocked from Quality Verified.", honesty: scorecard.honesty }
      : qualityVerified
        ? { ...scorecard, status: "quality_verified", summary: "Layer C human review approved this sample with evidence." }
        : scorecard,
    layerSummary: summarizeScorecardByLayer(scorecard.gates),
    qualityVerified,
    honesty: qualityVerified
      ? "This sample is Quality Verified for the bound SHA-256 only — not the whole product category."
      : persisted?.invalidated
        ? persisted.invalidateReason || "Prior review invalidated."
        : "Layer C awaiting complete human review — automated Layers A/B alone never produce Quality Verified.",
  };
}
