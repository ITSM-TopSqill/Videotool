/**
 * Shared visual+audio duration math for scene transitions.
 * True overlapping xfade shortens the finished timeline; audio mix must use the same duration.
 */

import { normalizeSceneTransition, type SceneTransitionKind } from "./timeline-settings";

export type SceneTransitionPlan = {
  kind: SceneTransitionKind;
  /** Overlap seconds consumed when joining this scene to the previous one (0 for cut / first scene). */
  overlapSeconds: number;
  /** FFmpeg xfade transition name when overlapping, else null (per-clip fade / cut). */
  xfadeName: string | null;
};

export type TimelineTransitionPlan = {
  scenes: SceneTransitionPlan[];
  /** Sum of scene durations before overlaps. */
  rawDurationSeconds: number;
  /** Finished timeline length after subtracting overlaps (preview ≡ render ≡ audio trim). */
  finishedDurationSeconds: number;
  /** True when any overlapping xfade is used. */
  usesOverlappingXfade: boolean;
};

function overlapForTransition(
  transition: SceneTransitionKind,
  previousDuration: number,
  currentDuration: number,
): { overlapSeconds: number; xfadeName: string | null } {
  if (transition === "cut") return { overlapSeconds: 0, xfadeName: null };
  const maxOverlap = Math.min(previousDuration, currentDuration) / 3;
  if (transition === "wipe-left") {
    return {
      overlapSeconds: Number(Math.min(0.6, Math.max(0.15, maxOverlap)).toFixed(3)),
      xfadeName: "wipeleft",
    };
  }
  if (transition === "wipe-right") {
    return {
      overlapSeconds: Number(Math.min(0.6, Math.max(0.15, maxOverlap)).toFixed(3)),
      xfadeName: "wiperight",
    };
  }
  if (transition === "dissolve") {
    return {
      overlapSeconds: Number(Math.min(0.8, Math.max(0.2, maxOverlap)).toFixed(3)),
      xfadeName: "fade",
    };
  }
  // Classic fade-through-black stays duration-preserving (per-clip fades, no overlap).
  return { overlapSeconds: 0, xfadeName: null };
}

export function planTimelineTransitions(
  scenes: Array<{ durationSeconds: number; transition?: string | null }>,
): TimelineTransitionPlan {
  const rawDurationSeconds = scenes.reduce((sum, scene) => sum + scene.durationSeconds, 0);
  const planned: SceneTransitionPlan[] = scenes.map((scene, index) => {
    const kind = normalizeSceneTransition(scene.transition);
    if (index === 0) {
      return { kind, overlapSeconds: 0, xfadeName: null };
    }
    const previous = scenes[index - 1]!;
    const { overlapSeconds, xfadeName } = overlapForTransition(kind, previous.durationSeconds, scene.durationSeconds);
    return { kind, overlapSeconds, xfadeName };
  });
  const overlapTotal = planned.reduce((sum, item) => sum + item.overlapSeconds, 0);
  const finishedDurationSeconds = Number(Math.max(0.1, rawDurationSeconds - overlapTotal).toFixed(3));
  return {
    scenes: planned,
    rawDurationSeconds,
    finishedDurationSeconds,
    usesOverlappingXfade: planned.some((item) => item.overlapSeconds > 0 && item.xfadeName),
  };
}

/** Absolute start time of each scene on the finished (post-xfade) timeline. */
export function sceneStartSecondsOnFinishedTimeline(
  scenes: Array<{ durationSeconds: number }>,
  plan: TimelineTransitionPlan,
): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (let index = 0; index < scenes.length; index += 1) {
    starts.push(Number(cursor.toFixed(3)));
    cursor += scenes[index]!.durationSeconds - (plan.scenes[index + 1]?.overlapSeconds || 0);
  }
  return starts;
}
