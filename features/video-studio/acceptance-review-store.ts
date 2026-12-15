/**
 * Shared Layer C reviews for genuine acceptance samples (owned Wan care MP4s).
 * Stored under .local-media/video-acceptance/layer-c-reviews/ so any tenant UI can load them.
 * Still bound to SHA-256; hash mismatch invalidates.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { LayerCPersistedReview } from "./layer-c-review";
import { invalidateReviewForHashChange } from "./layer-c-review";

function mediaRoot() {
  const configured = process.env.LOCAL_MEDIA_ROOT?.trim();
  return path.resolve(configured || path.join(process.cwd(), ".local-media"));
}

function reviewDir() {
  return path.join(mediaRoot(), "video-acceptance", "layer-c-reviews");
}

function reviewPath(sampleId: string) {
  if (!/^[a-z0-9][a-z0-9._-]{2,80}$/i.test(sampleId)) throw new Error("Invalid acceptance sample id.");
  return path.join(reviewDir(), `${sampleId}.json`);
}

export async function readAcceptanceSampleReview(sampleId: string): Promise<LayerCPersistedReview | null> {
  try {
    const raw = await readFile(reviewPath(sampleId), "utf8");
    const parsed = JSON.parse(raw) as LayerCPersistedReview;
    if (parsed?.version !== 1 || parsed.sampleId !== sampleId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function writeAcceptanceSampleReview(review: LayerCPersistedReview): Promise<LayerCPersistedReview> {
  await mkdir(reviewDir(), { recursive: true });
  await writeFile(reviewPath(review.sampleId), JSON.stringify(review, null, 2), "utf8");
  return review;
}

export async function loadAcceptanceReviewForHash(
  sampleId: string,
  currentSha256: string,
): Promise<LayerCPersistedReview | null> {
  const review = await readAcceptanceSampleReview(sampleId);
  if (!review) return null;
  const next = invalidateReviewForHashChange(review, currentSha256);
  if (next.invalidated && !review.invalidated) {
    await writeAcceptanceSampleReview(next);
  }
  return next;
}
