import type { DesignPage } from "./service";

export function moveDesignPage(pages: DesignPage[], index: number, direction: -1 | 1): DesignPage[] {
  const destination = index + direction;
  if (index < 0 || index >= pages.length || destination < 0 || destination >= pages.length) return pages;
  const reordered = [...pages];
  [reordered[index], reordered[destination]] = [reordered[destination]!, reordered[index]!];
  return reordered;
}

export function duplicateDesignPage(pages: DesignPage[], index: number, maxPages = 12): DesignPage[] {
  if (index < 0 || index >= pages.length || pages.length >= maxPages) return pages;
  const reordered = [...pages];
  const source = pages[index]!;
  reordered.splice(index + 1, 0, { ...source, imageAssetIds: [...source.imageAssetIds] });
  return reordered;
}
