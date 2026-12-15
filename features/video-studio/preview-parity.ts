/**
 * Preview evaluation that mirrors FFmpeg keyframe/transition timing.
 * UI playhead values must match what renderVideoProjectWithFfmpeg applies.
 */

import {
  evaluateKeyframeValue,
  overlayCornerToNormalized,
  type TimelineKeyframe,
} from "./keyframes";
import type { TimelineSettings } from "./timeline-settings";
import {
  planTimelineTransitions,
  sceneStartSecondsOnFinishedTimeline,
} from "./timeline-transitions";

export type OverlayPreviewState = {
  opacity: number;
  positionX: number;
  positionY: number;
  visible: boolean;
};

export function finishedTimelineDuration(
  scenes: Array<{ durationSeconds: number; transition?: string | null }>,
): number {
  return planTimelineTransitions(scenes).finishedDurationSeconds;
}

export function previewOverlayAtTime(input: {
  timeSeconds: number;
  timelineSettings: TimelineSettings;
  keyframes?: TimelineKeyframe[];
}): OverlayPreviewState {
  const settings = input.timelineSettings;
  const keys = input.keyframes || settings.keyframes || [];
  const corner = overlayCornerToNormalized(settings.overlay.position);
  const opacity = evaluateKeyframeValue(keys, {
    targetId: "overlay-logo",
    property: "opacity",
    timeSeconds: input.timeSeconds,
    fallback: 1,
  });
  const positionX = evaluateKeyframeValue(keys, {
    targetId: "overlay-logo",
    property: "positionX",
    timeSeconds: input.timeSeconds,
    fallback: corner.positionX,
  });
  const positionY = evaluateKeyframeValue(keys, {
    targetId: "overlay-logo",
    property: "positionY",
    timeSeconds: input.timeSeconds,
    fallback: corner.positionY,
  });
  const visible = input.timeSeconds >= settings.overlay.startSeconds
    && input.timeSeconds <= settings.overlay.endSeconds
    && !settings.mutedTracks.includes("overlay");
  return { opacity, positionX, positionY, visible };
}

export function previewMusicVolumeAtTime(input: {
  timeSeconds: number;
  timelineSettings: TimelineSettings;
  fallback: number;
}): number {
  if (input.timelineSettings.mutedTracks.includes("music")) return 0;
  return evaluateKeyframeValue(input.timelineSettings.keyframes || [], {
    targetId: "music-0",
    property: "volume",
    timeSeconds: input.timeSeconds,
    fallback: input.timelineSettings.trackVolumes.music ?? input.fallback,
  });
}

export function previewSceneStarts(
  scenes: Array<{ durationSeconds: number; transition?: string | null }>,
) {
  const plan = planTimelineTransitions(scenes);
  return {
    plan,
    starts: sceneStartSecondsOnFinishedTimeline(scenes, plan),
    finishedDurationSeconds: plan.finishedDurationSeconds,
  };
}
