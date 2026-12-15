/** Client-safe generation duration / resolution helpers (no DB / provider imports). */

export type GenerationExportResolution = "HD" | "FULL_HD" | "4K";

/** Clamp requested duration to the provider's verified max (owned Wan first bar ≤5s). */
export function clampGenerationDurationSeconds(requested: number, providerMaxSeconds: number | null | undefined) {
  const max = providerMaxSeconds && providerMaxSeconds > 0 ? providerMaxSeconds : 5;
  return Math.max(1, Math.min(max, Math.round(requested)));
}

/**
 * Prefer the requested export resolution when the provider advertises it.
 * Otherwise remap downward (4K → FULL_HD → HD) so Studio defaults like FULL_HD
 * still queue on owned Wan (HD / 1280×704 only) instead of WAITING_FOR_PROVIDER.
 */
export function coerceExportResolutionForProvider(
  requested: string,
  supported: readonly string[] | null | undefined,
): GenerationExportResolution {
  const order: GenerationExportResolution[] = ["4K", "FULL_HD", "HD"];
  const normalized = order.includes(requested as GenerationExportResolution)
    ? (requested as GenerationExportResolution)
    : "HD";
  const allowed = new Set(
    (supported || [])
      .map((item) => String(item).trim().toUpperCase())
      .filter((item): item is GenerationExportResolution => order.includes(item as GenerationExportResolution)),
  );
  if (allowed.size === 0) return normalized;
  if (allowed.has(normalized)) return normalized;
  const start = order.indexOf(normalized);
  for (let index = start; index < order.length; index += 1) {
    const candidate = order[index]!;
    if (allowed.has(candidate)) return candidate;
  }
  // Requested was lower than anything supported (e.g. HD when only FULL_HD) — pick best available.
  for (const candidate of order) {
    if (allowed.has(candidate)) return candidate;
  }
  return "HD";
}
