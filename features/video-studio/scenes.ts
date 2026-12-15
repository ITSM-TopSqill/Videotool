import type { VideoScene } from "./service";

const MAX_SCENES = 50;

export function moveVideoScene(scenes: VideoScene[], index: number, delta: -1 | 1): VideoScene[] {
  if (!Number.isInteger(index) || index < 0 || index >= scenes.length) throw new Error("Choose a valid storyboard scene to move.");
  const targetIndex = index + delta;
  if (targetIndex < 0 || targetIndex >= scenes.length) return scenes;
  const next = [...scenes];
  [next[index], next[targetIndex]] = [next[targetIndex]!, next[index]!];
  return next;
}

export function duplicateVideoScene(scenes: VideoScene[], index: number): VideoScene[] {
  const scene = scenes[index];
  if (!scene) throw new Error("Choose a storyboard scene to duplicate.");
  if (scenes.length >= MAX_SCENES) throw new Error(`A video storyboard can contain no more than ${MAX_SCENES} scenes.`);
  const copy: VideoScene = {
    ...scene,
    title: `${scene.title.slice(0, 113).trimEnd()} (copy)`,
  };
  return [...scenes.slice(0, index + 1), copy, ...scenes.slice(index + 1)];
}

export function removeVideoScene(scenes: VideoScene[], index: number): VideoScene[] {
  if (scenes.length <= 1) throw new Error("A storyboard must keep at least one scene.");
  if (!Number.isInteger(index) || index < 0 || index >= scenes.length) throw new Error("Choose a valid storyboard scene to remove.");
  return scenes.filter((_, sceneIndex) => sceneIndex !== index);
}

export function getVideoTimeline(scenes: VideoScene[], targetDurationSeconds: number) {
  const plannedSeconds = scenes.reduce((total, scene) => total + scene.durationSeconds, 0);
  return {
    plannedSeconds,
    targetDurationSeconds,
    remainingSeconds: Math.max(0, targetDurationSeconds - plannedSeconds),
    overrunSeconds: Math.max(0, plannedSeconds - targetDurationSeconds),
  };
}

/**
 * Redistribute scene durations so their sum equals the project target.
 * Keeps relative proportions; last scene absorbs rounding remainder. Minimum 1s per scene.
 */
/**
 * Conventional helper: distribute script paragraphs into scene narration slots.
 * Does not invent AI voice or lip-sync — narration text only.
 */
export function applyScriptToSceneNarrations(scenes: VideoScene[], script: string): VideoScene[] {
  if (!scenes.length) throw new Error("A storyboard must keep at least one scene.");
  const parts = script
    .split(/\n+|(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (!parts.length) throw new Error("Add script text before applying it to scene narration.");
  return scenes.map((scene, index) => {
    if (parts.length === 1) {
      return { ...scene, narration: parts[0]!.slice(0, 3000) };
    }
    if (index < parts.length) {
      return { ...scene, narration: parts[index]!.slice(0, 3000) };
    }
    return { ...scene, narration: parts[parts.length - 1]!.slice(0, 3000) };
  });
}

export function fitSceneDurationsToTarget(scenes: VideoScene[], targetDurationSeconds: number): VideoScene[] {
  if (!scenes.length) throw new Error("A storyboard must keep at least one scene.");
  const target = Math.max(scenes.length, Math.min(1800, Math.round(targetDurationSeconds)));
  const currentTotal = scenes.reduce((sum, scene) => sum + Math.max(1, scene.durationSeconds), 0);
  if (currentTotal <= 0) {
    const even = Math.max(1, Math.floor(target / scenes.length));
    return scenes.map((scene, index) => ({
      ...scene,
      durationSeconds: index === scenes.length - 1 ? target - even * (scenes.length - 1) : even,
    }));
  }
  const scaled = scenes.map((scene) => ({
    ...scene,
    durationSeconds: Math.max(1, Math.round((Math.max(1, scene.durationSeconds) / currentTotal) * target)),
  }));
  const scaledTotal = scaled.reduce((sum, scene) => sum + scene.durationSeconds, 0);
  const delta = target - scaledTotal;
  scaled[scaled.length - 1] = {
    ...scaled[scaled.length - 1]!,
    durationSeconds: Math.max(1, scaled[scaled.length - 1]!.durationSeconds + delta),
  };
  return scaled;
}

