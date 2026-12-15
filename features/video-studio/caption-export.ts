import type { CaptionCue, VideoScene } from "./service";

/** Builds WebVTT from scene-relative caption cues (conventional captions, not ASR). */
export function buildWebVttFromScenes(scenes: VideoScene[]) {
  const cues = flattenCaptionCues(scenes);
  const lines = ["WEBVTT", ""];
  cues.forEach((cue, index) => {
    lines.push(String(index + 1));
    lines.push(`${formatTimestamp(cue.startSeconds)} --> ${formatTimestamp(cue.endSeconds)}`);
    lines.push(cue.text);
    lines.push("");
  });
  return lines.join("\n");
}

/** Builds SRT from scene-relative caption cues (conventional captions, not ASR). */
export function buildSrtFromScenes(scenes: VideoScene[]) {
  const cues = flattenCaptionCues(scenes);
  return cues
    .map((cue, index) => `${index + 1}\n${formatSrtTimestamp(cue.startSeconds)} --> ${formatSrtTimestamp(cue.endSeconds)}\n${cue.text}\n`)
    .join("\n");
}

function flattenCaptionCues(scenes: VideoScene[]): CaptionCue[] {
  let cursor = 0;
  const cues: CaptionCue[] = [];
  for (const scene of scenes) {
    if (scene.captionCues.length) {
      for (const cue of scene.captionCues) {
        cues.push({
          startSeconds: Number((cursor + cue.startSeconds).toFixed(3)),
          endSeconds: Number((cursor + cue.endSeconds).toFixed(3)),
          text: cue.text.trim(),
        });
      }
    } else if (scene.narration.trim()) {
      cues.push({
        startSeconds: cursor,
        endSeconds: cursor + scene.durationSeconds,
        text: scene.narration.trim().slice(0, 500),
      });
    }
    cursor += scene.durationSeconds;
  }
  return cues.filter((cue) => cue.endSeconds > cue.startSeconds && cue.text);
}

function formatTimestamp(seconds: number) {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}.${String(ms).padStart(3, "0")}`;
}

function formatSrtTimestamp(seconds: number) {
  return formatTimestamp(seconds).replace(".", ",");
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}
