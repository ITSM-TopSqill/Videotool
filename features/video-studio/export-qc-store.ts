/**
 * Persist Layer A/B probe + Layer C reviews bound to export SHA-256.
 * File-backed under LOCAL_MEDIA_ROOT / .local-media — tenant-scoped paths.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { ExportProbeRecord } from "./export-probe";
import type { LayerCPersistedReview } from "./layer-c-review";

export type ExportQcBundle = {
  version: 1;
  organizationId: string;
  workspaceId: string;
  exportAssetId: string | null;
  sampleId: string;
  exportSha256: string;
  layerA: ExportProbeRecord["layers"]["A_technical"] | null;
  layerB: ExportProbeRecord["layers"]["B_av_signals"] | null;
  probeHonesty: string;
  probedAt: string;
  layerCReview: LayerCPersistedReview | null;
  updatedAt: string;
};

function mediaRoot() {
  const configured = process.env.LOCAL_MEDIA_ROOT?.trim();
  return path.resolve(configured || path.join(process.cwd(), ".local-media"));
}

function qcRoot(organizationId: string, workspaceId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(organizationId) || !/^[0-9a-f-]{36}$/i.test(workspaceId)) {
    throw new Error("Invalid organization or workspace id for QC storage.");
  }
  return path.join(mediaRoot(), "video-qc", organizationId, workspaceId);
}

function reviewPath(organizationId: string, workspaceId: string, sha256: string) {
  if (!/^[0-9a-f]{64}$/i.test(sha256)) throw new Error("QC storage requires a 64-character SHA-256.");
  return path.join(qcRoot(organizationId, workspaceId), `${sha256.toLowerCase()}.json`);
}

export async function readExportQcBundle(
  organizationId: string,
  workspaceId: string,
  sha256: string,
): Promise<ExportQcBundle | null> {
  try {
    const raw = await readFile(reviewPath(organizationId, workspaceId, sha256), "utf8");
    const parsed = JSON.parse(raw) as ExportQcBundle;
    if (parsed?.version !== 1 || parsed.exportSha256?.toLowerCase() !== sha256.toLowerCase()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function writeExportQcBundle(bundle: ExportQcBundle): Promise<ExportQcBundle> {
  const dir = qcRoot(bundle.organizationId, bundle.workspaceId);
  await mkdir(dir, { recursive: true });
  const next: ExportQcBundle = {
    ...bundle,
    exportSha256: bundle.exportSha256.toLowerCase(),
    updatedAt: new Date().toISOString(),
  };
  await writeFile(reviewPath(bundle.organizationId, bundle.workspaceId, next.exportSha256), JSON.stringify(next, null, 2), "utf8");
  return next;
}

export function buildQcBundleFromProbe(input: {
  organizationId: string;
  workspaceId: string;
  sampleId: string;
  exportAssetId?: string | null;
  probe: ExportProbeRecord;
  layerCReview?: LayerCPersistedReview | null;
}): ExportQcBundle {
  return {
    version: 1,
    organizationId: input.organizationId,
    workspaceId: input.workspaceId,
    exportAssetId: input.exportAssetId || null,
    sampleId: input.sampleId,
    exportSha256: input.probe.sha256.toLowerCase(),
    layerA: input.probe.layers.A_technical,
    layerB: input.probe.layers.B_av_signals,
    probeHonesty: input.probe.honesty,
    probedAt: input.probe.probedAt,
    layerCReview: input.layerCReview || null,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * If a review exists for an old hash and the asset now has a new hash,
 * return an invalidated copy (caller may persist under the old hash for audit).
 */
export function staleReviewAgainstCurrentHash(
  bundle: ExportQcBundle | null,
  currentSha256: string,
): { stale: boolean; reason: string | null } {
  if (!bundle) return { stale: false, reason: null };
  if (bundle.exportSha256.toLowerCase() === currentSha256.toLowerCase()) {
    return { stale: false, reason: null };
  }
  return {
    stale: true,
    reason: `QC evidence for ${bundle.exportSha256.slice(0, 12)}… does not match current export ${currentSha256.slice(0, 12)}…`,
  };
}
