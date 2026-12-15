import assert from "node:assert/strict";
import test from "node:test";
import {
  applyConsistencyToPrompt,
  buildConsistencyConstraints,
  mergeNegativePrompt,
} from "../features/video-studio/consistency";
import { buildStructuredPromptDraft } from "../features/video-studio/prompt-enhancement";
import { emptyReferencePacks } from "../features/video-studio/reference-packs";

test("consistency helpers build textual locks without claiming visual adapters", () => {
  const constraints = buildConsistencyConstraints({
    ...emptyReferencePacks(),
    characters: [{ id: "c1", name: "Maya", notes: "red jacket", assetIds: [] }],
    products: [{ id: "p1", name: "AeroBuds", notes: "", assetIds: [] }],
    brands: [{ id: "b1", name: "AeroAudio", notes: "teal mark", assetIds: [] }],
  });
  assert.equal(constraints.hasPacks, true);
  assert.ok(constraints.continuityPromptBlock.includes('Character "Maya"'));
  assert.ok(constraints.continuityPromptBlock.includes('Product "AeroBuds"'));
  assert.match(constraints.honesty, /not claimed available/i);
  assert.ok(constraints.negativePromptAdditions.includes("identity drift"));
});

test("applyConsistencyToPrompt appends locks once", () => {
  const packs = {
    ...emptyReferencePacks(),
    products: [{ id: "p1", name: "Widget", notes: "", assetIds: [] }],
  };
  const once = applyConsistencyToPrompt("Launch the widget", packs);
  assert.ok(once.includes("Continuity locks"));
  const twice = applyConsistencyToPrompt(once, packs);
  assert.equal(twice, once);
});

test("prompt drafts include pack locks in subject consistency", () => {
  const draft = buildStructuredPromptDraft({
    originalPrompt: "Show the earbuds opening and closing with a clear CTA",
    selected: [],
    productionCategoryId: "marketing-advertising",
    referencePacks: {
      ...emptyReferencePacks(),
      products: [{ id: "p1", name: "AeroBuds Pro", notes: "matte black", assetIds: [] }],
      brands: [{ id: "b1", name: "AeroAudio", notes: "", assetIds: [] }],
    },
  });
  assert.match(draft.subjectConsistency, /AeroBuds Pro/);
  assert.match(draft.improvedProfessional, /Continuity locks|AeroBuds Pro/);
  assert.match(draft.negativePrompt, /brand color mismatch|identity drift/);
  assert.match(draft.honestyNotice, /Textual continuity|not AI-generated/);
});

test("mergeNegativePrompt deduplicates continuity terms", () => {
  const merged = mergeNegativePrompt("blurry, identity drift", {
    ...emptyReferencePacks(),
    brands: [{ id: "b1", name: "Brand", notes: "", assetIds: [] }],
  });
  assert.equal(merged.split(",").filter((part) => part.trim() === "identity drift").length, 1);
});
