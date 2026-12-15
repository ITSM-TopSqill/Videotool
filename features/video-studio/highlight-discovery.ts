import type { TranscriptionCue } from "@/features/ai-asr/registry";
import { discoverTranscriptionProvider } from "@/features/ai-asr/registry";
import { buildReelCollectionFromHighlights } from "./reel-packaging";
import { isApproved } from "@/features/ai-video/adapters/approval";
import {
  parseTranscriptCuesFromText,
  scoreHighlightsFromTranscript,
  type HighlightCandidate,
} from "./transcript-highlights";

export type { HighlightCandidate };
export { parseTranscriptCuesFromText, scoreHighlightsFromTranscript };

/**
 * Automatic highlight discovery from ASR cues — not FFmpeg scene detection.
 * Requires an approved ASR provider; returns candidates for the existing reel packager.
 */
export async function discoverHighlightsForSource(input: {
  sourceAssetId: string;
  audioPathOrUrl: string;
  language?: string;
  aspectRatio?: string;
  exportResolution?: string;
}) {
  if (!isApproved("ASR_PROVIDER_APPROVED")) {
    throw new Error("Automatic highlight discovery requires ASR_PROVIDER_APPROVED=true and a configured transcription provider. Manual reel ranges remain available.");
  }
  const provider = discoverTranscriptionProvider();
  if (!provider) throw new Error("No transcription provider is configured for automatic highlight discovery.");
  const transcript = await provider.transcribe({ audioPathOrUrl: input.audioPathOrUrl, language: input.language });
  const highlights = scoreHighlightsFromTranscript(transcript.cues as TranscriptionCue[]);
  if (!highlights.length) throw new Error("Transcription succeeded but no highlight-sized segments were found.");
  const collection = buildReelCollectionFromHighlights(
    input.sourceAssetId,
    highlights.map((item) => ({ startSeconds: item.startSeconds, endSeconds: item.endSeconds, title: item.title })),
    {
      aspectRatio: input.aspectRatio ?? "9:16",
      exportResolution: input.exportResolution ?? "HD",
      brandingEnabled: true,
    },
  );
  return { transcript, highlights, reelCollection: collection, providerId: provider.id };
}
