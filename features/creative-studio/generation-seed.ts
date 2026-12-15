import { createHash } from "node:crypto";

/** Stable per-job variation seed so a worker restart can reproduce a slot. */
export function deterministicGenerationSeed(jobId: string, variationIndex: number) {
  if (!jobId || !Number.isInteger(variationIndex) || variationIndex < 0 || variationIndex > 3) throw new Error("Invalid generation variation slot.");
  return createHash("sha256").update(`${jobId}:${variationIndex}`).digest().readUInt32BE(0) % 2_147_483_647;
}
