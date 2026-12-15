/**
 * Executable category quality scorecards (Q-* gates).
 * Does not invent visual AI scores — requires measured/human inputs.
 * Professional Quality Verified only when all required gates pass with evidence.
 */

import { listActiveVideoProductionCategories, type VideoProductionCategoryId } from "./production-categories";

export type GateResult = "pass" | "fail" | "not_evaluated" | "blocked" | "na";

export type QualityGateId =
  | "Q-SUB" | "Q-MOT" | "Q-CAM" | "Q-TMP" | "Q-LIT" | "Q-STILL" | "Q-DUR" | "Q-TECH" | "Q-I2V" | "Q-META"
  | "Q-BLACK" | "Q-SIL" | "Q-CLIP" | "Q-SYNC" | "Q-MISS" | "Q-SUBT"
  | "C-CONT" | "C-HOOK" | "C-CTA" | "C-BRAND" | "C-SPEECH" | "C-SPEAKER" | "C-LIP" | "C-PRODUCT" | "C-CLAIM" | "C-SAFE";

/** A = automated technical; B = automated AV signals; C = human assessment. */
export type QualityLayer = "A_technical" | "B_av_signals" | "C_human";

export type GateScore = {
  id: QualityGateId;
  label: string;
  result: GateResult;
  evidence: string;
  required: boolean;
  layer: QualityLayer;
};

export type CategoryScorecard = {
  categoryId: VideoProductionCategoryId | "animation-cartoons";
  categoryName: string;
  evaluatedAt: string;
  gates: GateScore[];
  requiredPassed: number;
  requiredTotal: number;
  optionalPassed: number;
  status: "not_started" | "in_development" | "implemented_unverified" | "verified_working" | "quality_verified" | "blocked" | "deferred";
  summary: string;
  honesty: string;
};

export type ProbeEvidence = {
  /** ffprobe / export metadata */
  width?: number;
  height?: number;
  durationSeconds?: number;
  fps?: number;
  codec?: string;
  sha256?: string;
  requestedDurationSeconds?: number;
  /** Motion heuristic: mean frame difference 0–1 when measured */
  meanFrameDiff?: number;
  stillMasqueradeSuspected?: boolean;
  /** Human / reviewer flags */
  subjectIdentifiable?: boolean;
  meaningfulMotion?: boolean;
  cameraNatural?: boolean;
  temporalStable?: boolean;
  lightingCoherent?: boolean;
  photographicI2vSource?: boolean | null;
  checkpointId?: string;
  seed?: number | null;
  sampleSteps?: number | null;
  attentionBackend?: string;
  /** Category axes */
  hookInFirstSeconds?: boolean;
  ctaReadable?: boolean;
  brandSafe?: boolean;
  speechIntelligible?: boolean;
  speakerSeparationClear?: boolean;
  lipSyncAcceptable?: boolean | null;
  productReadable?: boolean;
  claimsHonestlyLabeled?: boolean;
  verticalSafeAreas?: boolean;
  continuityAcrossScenes?: boolean;
  /** Layer B automated signals */
  blackFrameRatio?: number;
  silenceRatio?: number;
  clippingSuspected?: boolean;
  frozenFrameEvents?: number;
  aspectRatio?: string;
  avStartDeltaMs?: number;
  subtitleTimingIssues?: string[];
  missingMediaRefs?: string[];
};

const SHARED: Array<{ id: QualityGateId; label: string; required: boolean; layer: QualityLayer }> = [
  { id: "Q-SUB", label: "Subject identifiable", required: true, layer: "C_human" },
  { id: "Q-MOT", label: "Meaningful motion ≥80%", required: true, layer: "C_human" },
  { id: "Q-CAM", label: "Natural camera / no random warp", required: true, layer: "C_human" },
  { id: "Q-TMP", label: "Temporal stability", required: true, layer: "C_human" },
  { id: "Q-LIT", label: "Coherent lighting/composition", required: true, layer: "C_human" },
  { id: "Q-STILL", label: "Not a static masquerade", required: true, layer: "B_av_signals" },
  { id: "Q-DUR", label: "Duration within ±10% of request (model max)", required: true, layer: "A_technical" },
  { id: "Q-TECH", label: "Valid codec / dims / fps / hash", required: true, layer: "A_technical" },
  { id: "Q-META", label: "Provenance logged", required: true, layer: "A_technical" },
  { id: "Q-I2V", label: "Photographic I2V source (when I2V)", required: false, layer: "A_technical" },
  { id: "Q-BLACK", label: "Black-frame ratio within tolerance", required: false, layer: "B_av_signals" },
  { id: "Q-SIL", label: "Silence ratio within tolerance", required: false, layer: "B_av_signals" },
  { id: "Q-CLIP", label: "Audio clipping not suspected", required: false, layer: "B_av_signals" },
  { id: "Q-SYNC", label: "A/V start delta measurable / small", required: false, layer: "B_av_signals" },
  { id: "Q-MISS", label: "No missing media references", required: true, layer: "A_technical" },
  { id: "Q-SUBT", label: "Subtitle cue timing valid", required: false, layer: "A_technical" },
];

const CATEGORY_EXTRA: Record<string, Array<{ id: QualityGateId; label: string; required: boolean; layer: QualityLayer }>> = {
  "cinematic-movie": [{ id: "C-CONT", label: "Continuity across scenes", required: true, layer: "C_human" }],
  "marketing-advertising": [
    { id: "C-HOOK", label: "Hook in first 1–3s", required: true, layer: "C_human" },
    { id: "C-CTA", label: "CTA readable", required: true, layer: "C_human" },
    { id: "C-BRAND", label: "Brand/logo safe", required: true, layer: "C_human" },
  ],
  "social-creator": [
    { id: "C-SAFE", label: "Vertical safe areas + caption legibility", required: true, layer: "C_human" },
    { id: "C-HOOK", label: "Hook early", required: false, layer: "C_human" },
  ],
  "podcasts-conversations": [
    { id: "C-SPEECH", label: "Speech intelligible", required: true, layer: "C_human" },
    { id: "C-SPEAKER", label: "Speaker change clarity", required: true, layer: "C_human" },
  ],
  "interviews-presenters": [
    { id: "C-SPEECH", label: "Presenter VO intelligible", required: true, layer: "C_human" },
    { id: "C-LIP", label: "Lip-sync acceptable (avatar path)", required: false, layer: "C_human" },
  ],
  "product-project-demos": [{ id: "C-PRODUCT", label: "Product/UI readable; steps clear", required: true, layer: "C_human" }],
  "documentary-educational": [{ id: "C-CLAIM", label: "Claims honestly labeled", required: true, layer: "C_human" }],
  "custom-production": [],
  "animation-cartoons": [{ id: "C-CONT", label: "Style/character lock (dedicated animation)", required: true, layer: "C_human" }],
};

function boolGate(value: boolean | undefined, passEvidence: string, failEvidence: string): { result: GateResult; evidence: string } {
  if (value === undefined) return { result: "not_evaluated", evidence: "No reviewer/measurement input." };
  return value
    ? { result: "pass", evidence: passEvidence }
    : { result: "fail", evidence: failEvidence };
}

function evaluateShared(probe: ProbeEvidence): GateScore[] {
  const gates: GateScore[] = [];
  for (const def of SHARED) {
    let scored: { result: GateResult; evidence: string };
    switch (def.id) {
      case "Q-SUB":
        scored = boolGate(probe.subjectIdentifiable, "Subject judged identifiable.", "Subject not identifiable.");
        break;
      case "Q-MOT":
        if (probe.meaningfulMotion !== undefined) {
          scored = boolGate(probe.meaningfulMotion, "Meaningful motion confirmed by review.", "Motion insufficient.");
        } else if (probe.meanFrameDiff !== undefined) {
          // Automated frame-diff is informational only — never alone satisfies the human motion gate.
          scored = {
            result: "not_evaluated",
            evidence: `Automated meanFrameDiff=${probe.meanFrameDiff} (Layer B signal). Human motion judgment still required.`,
          };
        } else {
          scored = { result: "not_evaluated", evidence: "No motion measurement." };
        }
        break;
      case "Q-CAM":
        scored = boolGate(probe.cameraNatural, "Camera motion acceptable.", "Camera unnatural / warp.");
        break;
      case "Q-TMP":
        scored = boolGate(probe.temporalStable, "Temporal stability OK.", "Flicker/morph/jump detected.");
        break;
      case "Q-LIT":
        scored = boolGate(probe.lightingCoherent, "Look coherent.", "Lighting/composition weak.");
        break;
      case "Q-STILL":
        if (probe.stillMasqueradeSuspected === true) {
          scored = { result: "fail", evidence: "Still masquerade suspected." };
        } else if (probe.stillMasqueradeSuspected === false || probe.meaningfulMotion === true) {
          scored = { result: "pass", evidence: "Not a single-still masquerade." };
        } else {
          scored = { result: "not_evaluated", evidence: "Still check not run." };
        }
        break;
      case "Q-DUR": {
        const got = probe.durationSeconds;
        const want = probe.requestedDurationSeconds;
        if (got === undefined || want === undefined) {
          scored = { result: "not_evaluated", evidence: "Duration pair missing." };
        } else {
          const ok = Math.abs(got - want) <= Math.max(0.5, want * 0.1);
          scored = ok
            ? { result: "pass", evidence: `duration ${got}s vs requested ${want}s` }
            : { result: "fail", evidence: `duration ${got}s vs requested ${want}s` };
        }
        break;
      }
      case "Q-TECH": {
        const techOk = Boolean(probe.width && probe.height && probe.codec && probe.sha256 && (probe.fps || 0) > 0);
        scored = techOk
          ? { result: "pass", evidence: `${probe.width}x${probe.height} ${probe.codec} @ ${probe.fps}fps sha=${probe.sha256?.slice(0, 12)}` }
          : { result: "not_evaluated", evidence: "Incomplete ffprobe/hash evidence." };
        break;
      }
      case "Q-META": {
        const metaOk = Boolean(probe.checkpointId || probe.attentionBackend || probe.seed !== undefined);
        scored = metaOk
          ? { result: "pass", evidence: `ckpt=${probe.checkpointId || "n/a"} seed=${probe.seed ?? "n/a"} attn=${probe.attentionBackend || "n/a"}` }
          : { result: "not_evaluated", evidence: "Provenance fields missing." };
        break;
      }
      case "Q-I2V":
        if (probe.photographicI2vSource === null || probe.photographicI2vSource === undefined) {
          scored = { result: "na", evidence: "Not an I2V acceptance run." };
        } else {
          scored = boolGate(probe.photographicI2vSource, "Photographic I2V source.", "Non-photographic / placeholder I2V source.");
        }
        break;
      case "Q-BLACK":
        if (probe.blackFrameRatio === undefined) scored = { result: "not_evaluated", evidence: "Black-frame analysis not run." };
        else if (probe.blackFrameRatio <= 0.15) scored = { result: "pass", evidence: `blackFrameRatio=${probe.blackFrameRatio}` };
        else scored = { result: "fail", evidence: `blackFrameRatio=${probe.blackFrameRatio}` };
        break;
      case "Q-SIL":
        if (probe.silenceRatio === undefined) scored = { result: "not_evaluated", evidence: "Silence analysis not run." };
        else if (probe.silenceRatio <= 0.5) scored = { result: "pass", evidence: `silenceRatio=${probe.silenceRatio}` };
        else scored = { result: "fail", evidence: `silenceRatio=${probe.silenceRatio}` };
        break;
      case "Q-CLIP":
        if (probe.clippingSuspected === undefined) scored = { result: "not_evaluated", evidence: "Clipping analysis not run." };
        else scored = boolGate(!probe.clippingSuspected, "No clipping suspected.", "Clipping suspected from peak levels.");
        break;
      case "Q-SYNC":
        if (probe.avStartDeltaMs === undefined) scored = { result: "not_evaluated", evidence: "A/V start delta not measured." };
        else if (Math.abs(probe.avStartDeltaMs) <= 100) scored = { result: "pass", evidence: `avStartDeltaMs=${probe.avStartDeltaMs}` };
        else scored = { result: "fail", evidence: `avStartDeltaMs=${probe.avStartDeltaMs}` };
        break;
      case "Q-MISS":
        if (probe.missingMediaRefs === undefined) scored = { result: "not_evaluated", evidence: "Missing-media inventory not supplied." };
        else if (!probe.missingMediaRefs.length) scored = { result: "pass", evidence: "No missing media refs." };
        else scored = { result: "fail", evidence: `Missing: ${probe.missingMediaRefs.join(", ")}` };
        break;
      case "Q-SUBT":
        if (probe.subtitleTimingIssues === undefined) scored = { result: "na", evidence: "No subtitle cues supplied." };
        else if (!probe.subtitleTimingIssues.length) scored = { result: "pass", evidence: "Subtitle cue timing valid." };
        else scored = { result: "fail", evidence: probe.subtitleTimingIssues.join(" ") };
        break;
      default:
        scored = { result: "not_evaluated", evidence: "Unknown gate." };
    }
    gates.push({ ...def, ...scored });
  }
  return gates;
}

function evaluateCategoryExtras(categoryId: string, probe: ProbeEvidence): GateScore[] {
  const extras = CATEGORY_EXTRA[categoryId] || [];
  return extras.map((def) => {
    let scored: { result: GateResult; evidence: string };
    switch (def.id) {
      case "C-CONT":
        scored = boolGate(probe.continuityAcrossScenes, "Continuity acceptable.", "Continuity failed.");
        break;
      case "C-HOOK":
        scored = boolGate(probe.hookInFirstSeconds, "Hook present early.", "Hook missing.");
        break;
      case "C-CTA":
        scored = boolGate(probe.ctaReadable, "CTA readable.", "CTA weak/missing.");
        break;
      case "C-BRAND":
        scored = boolGate(probe.brandSafe, "Brand/logo safe.", "Brand treatment unsafe.");
        break;
      case "C-SPEECH":
        scored = boolGate(probe.speechIntelligible, "Speech intelligible.", "Speech unclear.");
        break;
      case "C-SPEAKER":
        scored = boolGate(probe.speakerSeparationClear, "Speakers clear.", "Speaker separation weak.");
        break;
      case "C-LIP":
        if (probe.lipSyncAcceptable === null || probe.lipSyncAcceptable === undefined) {
          scored = { result: "na", evidence: "Avatar/lip-sync path not used." };
        } else {
          scored = boolGate(probe.lipSyncAcceptable, "Lip-sync acceptable.", "Lip-sync failed.");
        }
        break;
      case "C-PRODUCT":
        scored = boolGate(probe.productReadable, "Product/UI readable.", "Product/UI not readable.");
        break;
      case "C-CLAIM":
        scored = boolGate(probe.claimsHonestlyLabeled, "Claims labeled honestly.", "Unverified claims presented as fact.");
        break;
      case "C-SAFE":
        scored = boolGate(probe.verticalSafeAreas, "Safe areas OK.", "Crop/caption unsafe.");
        break;
      default:
        scored = { result: "not_evaluated", evidence: "Unknown category gate." };
    }
    return { ...def, ...scored };
  });
}

export function evaluateCategoryScorecard(input: {
  categoryId: string;
  categoryName?: string;
  probe: ProbeEvidence;
  deferred?: boolean;
}): CategoryScorecard {
  const categoryId = input.categoryId as VideoProductionCategoryId | "animation-cartoons";
  const gates = [
    ...evaluateShared(input.probe),
    ...evaluateCategoryExtras(categoryId, input.probe),
  ];
  if (input.deferred) {
    return {
      categoryId,
      categoryName: input.categoryName || categoryId,
      evaluatedAt: new Date().toISOString(),
      gates: gates.map((gate) => ({ ...gate, result: gate.result === "na" ? "na" : "blocked" })),
      requiredPassed: 0,
      requiredTotal: gates.filter((gate) => gate.required).length,
      optionalPassed: 0,
      status: "deferred",
      summary: "Category is DEFERRED — scorecard not used for active professional completion.",
      honesty: "Do not score Wan photoreal pilots as animation/professional passes for deferred categories.",
    };
  }

  const required = gates.filter((gate) => gate.required && gate.result !== "na");
  const requiredPassed = required.filter((gate) => gate.result === "pass").length;
  const requiredTotal = required.length;
  const optionalPassed = gates.filter((gate) => !gate.required && gate.result === "pass").length;
  const anyFail = required.some((gate) => gate.result === "fail");
  const anyMissing = required.some((gate) => gate.result === "not_evaluated" || gate.result === "blocked");

  let status: CategoryScorecard["status"] = "in_development";
  if (anyFail) status = "implemented_unverified";
  else if (anyMissing) status = "implemented_unverified";
  else if (requiredPassed === requiredTotal && requiredTotal > 0) status = "quality_verified";

  return {
    categoryId,
    categoryName: input.categoryName || categoryId,
    evaluatedAt: new Date().toISOString(),
    gates,
    requiredPassed,
    requiredTotal,
    optionalPassed,
    status,
    summary: anyFail
      ? `Failed ${required.filter((g) => g.result === "fail").map((g) => g.id).join(", ")}`
      : anyMissing
        ? `Incomplete evidence (${requiredPassed}/${requiredTotal} required gates passed).`
        : `All ${requiredTotal} required gates passed — Quality Verified for this sample only.`,
    honesty: "Quality Verified applies only to the evaluated sample with evidence — not the whole product category forever. Layer A/B automation alone is never sufficient.",
  };
}

export function summarizeScorecardByLayer(gates: GateScore[]) {
  const layers: QualityLayer[] = ["A_technical", "B_av_signals", "C_human"];
  return layers.map((layer) => {
    const subset = gates.filter((gate) => gate.layer === layer);
    return {
      layer,
      total: subset.length,
      pass: subset.filter((gate) => gate.result === "pass").length,
      fail: subset.filter((gate) => gate.result === "fail").length,
      notEvaluated: subset.filter((gate) => gate.result === "not_evaluated" || gate.result === "blocked").length,
      na: subset.filter((gate) => gate.result === "na").length,
    };
  });
}

export function listActiveCategoryScorecardTemplates() {
  return listActiveVideoProductionCategories().map((category) => ({
    categoryId: category.id,
    categoryName: category.name,
    sharedGates: SHARED.map((gate) => ({ id: gate.id, layer: gate.layer, required: gate.required })),
    extraGates: (CATEGORY_EXTRA[category.id] || []).map((gate) => ({ id: gate.id, layer: gate.layer, required: gate.required })),
  }));
}
