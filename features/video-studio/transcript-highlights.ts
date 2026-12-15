/** Browser-safe transcript helpers — no Node/ASR imports. */

export type TranscriptCue = { startSeconds: number; endSeconds: number; text: string };

export type HighlightCandidate = {
  startSeconds: number;
  endSeconds: number;
  title: string;
  score: number;
  rationale: string;
};

/**
 * Parses pasted transcript lines into cues without ASR.
 * Accepted lines: `start,end,text` or `start-end text` (seconds).
 */
export function parseTranscriptCuesFromText(raw: string): TranscriptCue[] {
  const cues: TranscriptCue[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const csv = trimmed.match(/^(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(.+)$/);
    if (csv) {
      const startSeconds = Number(csv[1]);
      const endSeconds = Number(csv[2]);
      const text = csv[3]!.trim();
      if (Number.isFinite(startSeconds) && Number.isFinite(endSeconds) && endSeconds > startSeconds && text) {
        cues.push({ startSeconds, endSeconds, text });
      }
      continue;
    }
    const ranged = trimmed.match(/^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s+(.+)$/);
    if (ranged) {
      const startSeconds = Number(ranged[1]);
      const endSeconds = Number(ranged[2]);
      const text = ranged[3]!.trim();
      if (Number.isFinite(startSeconds) && Number.isFinite(endSeconds) && endSeconds > startSeconds && text) {
        cues.push({ startSeconds, endSeconds, text });
      }
    }
  }
  return cues;
}

/**
 * Heuristic transcript understanding (keywords/structure) — not embedding AI / not ASR.
 */
export function scoreHighlightsFromTranscript(
  cues: TranscriptCue[],
  options?: { maxHighlights?: number; minDuration?: number; maxDuration?: number },
) {
  const maxHighlights = options?.maxHighlights ?? 6;
  const minDuration = options?.minDuration ?? 4;
  const maxDuration = options?.maxDuration ?? 45;
  const scored: HighlightCandidate[] = [];
  const totalSpan = cues.length ? Math.max(...cues.map((cue) => cue.endSeconds)) - Math.min(...cues.map((cue) => cue.startSeconds)) : 0;
  for (const [index, cue] of cues.entries()) {
    const duration = cue.endSeconds - cue.startSeconds;
    if (duration < minDuration) continue;
    const end = Math.min(cue.endSeconds, cue.startSeconds + maxDuration);
    const text = cue.text.trim();
    if (!text) continue;
    const keywords = (text.match(/\b(important|announce|launch|offer|result|summary|conclusion|key|must|new|today|exclusive|limited|discover|prove|win|breakthrough)\b/gi) ?? []).length;
    const questionBonus = /\?/.test(text) ? 8 : 0;
    const numberBonus = /\d/.test(text) ? 6 : 0;
    const position = totalSpan > 0 ? cue.startSeconds / totalSpan : index / Math.max(1, cues.length);
    const structuralBonus = position < 0.15 || position > 0.8 ? 10 : 0;
    const neighbor = cues[index + 1];
    const continuityBonus = neighbor && neighbor.startSeconds - cue.endSeconds < 1.5 ? 4 : 0;
    const score = Math.min(100, Math.round(text.length / 4 + keywords * 15 + Math.min(duration, 20) + questionBonus + numberBonus + structuralBonus + continuityBonus));
    scored.push({
      startSeconds: Number(cue.startSeconds.toFixed(3)),
      endSeconds: Number(end.toFixed(3)),
      title: text.slice(0, 80),
      score,
      rationale: keywords || questionBonus || structuralBonus
        ? "Heuristic transcript understanding (keywords/structure) — not embedding AI until an approved model is loaded"
        : "Length-weighted transcript segment — not embedding AI until an approved model is loaded",
    });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, maxHighlights);
}
