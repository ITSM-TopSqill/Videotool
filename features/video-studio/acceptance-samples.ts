/**
 * Catalog of genuine acceptance media (owned Wan care samples) for Layer C UI.
 * Paths are local acceptance fixtures — labeled honestly; not workspace library uploads.
 */

import { access } from "node:fs/promises";
import path from "node:path";

export type AcceptanceSample = {
  sampleId: string;
  title: string;
  categoryId: string;
  categoryName: string;
  mediaKind: "owned-wan-t2v" | "owned-wan-i2v";
  relativePath: string;
  expectedSha256: string;
  checkpointId: string;
  seed: number;
  attentionBackend: string;
  photographicI2vSource: boolean | null;
  honesty: string;
};

export const OWNED_WAN_ACCEPTANCE_SAMPLES: AcceptanceSample[] = [
  {
    sampleId: "wan-a40-care-t2v",
    title: "Owned Wan A40 care T2V",
    categoryId: "cinematic-movie",
    categoryName: "Cinematic / movie",
    mediaKind: "owned-wan-t2v",
    relativePath: "video-acceptance/wan-a40-care-t2v.mp4",
    expectedSha256: "e65b3c13552cd049dd526d6f911d27925490308e8a5357a11285aa5a714aae55",
    checkpointId: "Wan-AI/Wan2.2-TI2V-5B",
    seed: 42,
    attentionBackend: "torch-sdpa",
    photographicI2vSource: null,
    honesty: "Genuine owned Wan TI2V-5B text-to-video from A40 care session. Not fixture lavfi.",
  },
  {
    sampleId: "wan-a40-care-i2v",
    title: "Owned Wan A40 care I2V",
    categoryId: "product-project-demos",
    categoryName: "Product / project demos",
    mediaKind: "owned-wan-i2v",
    relativePath: "video-acceptance/wan-a40-care-i2v.mp4",
    expectedSha256: "b1526ef0bbf13d315201a050e841f91dcf3a3edc1734d356b650ec48dc09b39d",
    checkpointId: "Wan-AI/Wan2.2-TI2V-5B",
    seed: 7,
    attentionBackend: "torch-sdpa",
    photographicI2vSource: true,
    honesty: "Genuine owned Wan TI2V-5B image-to-video from A40 care session. Photographic still source.",
  },
];

function mediaRoot() {
  const configured = process.env.LOCAL_MEDIA_ROOT?.trim();
  return path.resolve(configured || path.join(process.cwd(), ".local-media"));
}

export function resolveAcceptanceSamplePath(sample: AcceptanceSample) {
  return path.join(mediaRoot(), sample.relativePath);
}

export function getAcceptanceSample(sampleId: string): AcceptanceSample | null {
  return OWNED_WAN_ACCEPTANCE_SAMPLES.find((sample) => sample.sampleId === sampleId) || null;
}

export async function listAvailableAcceptanceSamples() {
  const items = [];
  for (const sample of OWNED_WAN_ACCEPTANCE_SAMPLES) {
    const filePath = resolveAcceptanceSamplePath(sample);
    let available = false;
    try {
      await access(filePath);
      available = true;
    } catch {
      available = false;
    }
    items.push({ ...sample, available, absolutePath: filePath });
  }
  return items;
}
