/**
 * No-cost character / product / brand consistency helpers.
 * Builds textual continuity constraints from reference packs.
 * Does not claim IP-Adapter / face-lock / brand-embedding until those adapters exist.
 */

import {
  emptyReferencePacks,
  type ProductionReferencePacks,
  type ReferenceEntry,
} from "./reference-packs";

export type ConsistencyConstraintSet = {
  subjectLocks: string[];
  productLocks: string[];
  brandLocks: string[];
  speakerLocks: string[];
  presenterLocks: string[];
  continuityPromptBlock: string;
  negativePromptAdditions: string;
  honesty: string;
  hasPacks: boolean;
};

function named(entries: ReferenceEntry[], kind: string): string[] {
  return entries
    .filter((entry) => entry.name.trim())
    .map((entry) => {
      const notes = entry.notes.trim();
      return notes ? `${kind} "${entry.name}" (${notes})` : `${kind} "${entry.name}"`;
    });
}

export function buildConsistencyConstraints(
  packsInput?: ProductionReferencePacks | null,
): ConsistencyConstraintSet {
  const packs = packsInput || emptyReferencePacks();
  const subjectLocks = named(packs.characters, "Character");
  const productLocks = named(packs.products, "Product");
  const brandLocks = named(packs.brands, "Brand");
  const speakerLocks = named(packs.speakers, "Speaker");
  const presenterLocks = named(packs.presenters, "Presenter");
  const all = [...subjectLocks, ...productLocks, ...brandLocks, ...speakerLocks, ...presenterLocks];
  const hasPacks = all.length > 0;

  const continuityPromptBlock = hasPacks
    ? [
        "Continuity locks (keep identity and branding consistent across scenes):",
        ...all.map((line) => `- ${line}`),
        packs.likenessConsent.granted
          ? "- Likeness/voice consent is recorded on this project."
          : "- Likeness/voice replication remains blocked until consent is granted.",
      ].join("\n")
    : "No reference packs selected — subject continuity relies on the brief alone.";

  const negativePromptAdditions = hasPacks
    ? "identity drift, logo warp, product shape change, brand color mismatch, face morph between shots"
    : "";

  return {
    subjectLocks,
    productLocks,
    brandLocks,
    speakerLocks,
    presenterLocks,
    continuityPromptBlock,
    negativePromptAdditions,
    honesty:
      "Textual continuity constraints only. Face-lock, IP-Adapter, and brand-embedding adapters are not claimed available.",
    hasPacks,
  };
}

/** Append continuity block to a generation/prompt string without inventing visual AI locks. */
export function applyConsistencyToPrompt(prompt: string, packs?: ProductionReferencePacks | null): string {
  const constraints = buildConsistencyConstraints(packs);
  if (!constraints.hasPacks) return prompt;
  const base = (prompt || "").trim();
  if (!base) return constraints.continuityPromptBlock;
  if (base.includes("Continuity locks")) return base;
  return `${base}\n\n${constraints.continuityPromptBlock}\n(${constraints.honesty})`;
}

export function mergeNegativePrompt(base: string, packs?: ProductionReferencePacks | null): string {
  const constraints = buildConsistencyConstraints(packs);
  const parts = [base.trim(), constraints.negativePromptAdditions.trim()].filter(Boolean);
  return [...new Set(parts.join(", ").split(",").map((part) => part.trim()).filter(Boolean))].join(", ");
}
