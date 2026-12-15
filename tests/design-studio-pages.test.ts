import assert from "node:assert/strict";
import { test } from "node:test";
import { duplicateDesignPage, moveDesignPage } from "../features/design-studio/page-order";

const pages = [
  { heading: "Cover", body: "Intro", highlight: "Brand", imageAssetIds: ["image-a"] },
  { heading: "Services", body: "Details", highlight: "Value", imageAssetIds: ["image-b"] },
  { heading: "Contact", body: "Next", highlight: "CTA", imageAssetIds: [] },
];

test("brochure page moves preserve the full page data and enforce document boundaries", () => {
  const reordered = moveDesignPage(pages, 0, 1);
  assert.deepEqual(reordered.map((page) => page.heading), ["Services", "Cover", "Contact"]);
  assert.deepEqual(reordered[0], pages[1]);
  assert.equal(moveDesignPage(pages, 0, -1), pages);
  assert.equal(moveDesignPage(pages, 3, -1), pages);
});

test("duplicating a brochure page inserts an independent page with reusable image references", () => {
  const duplicated = duplicateDesignPage(pages, 1);
  assert.deepEqual(duplicated.map((page) => page.heading), ["Cover", "Services", "Services", "Contact"]);
  assert.deepEqual(duplicated[2]?.imageAssetIds, ["image-b"]);
  assert.notEqual(duplicated[2]?.imageAssetIds, pages[1]?.imageAssetIds);
  assert.equal(duplicateDesignPage(pages, 0, 3), pages);
  assert.equal(duplicateDesignPage(pages, -1), pages);
});
