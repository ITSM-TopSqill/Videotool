import type { VideoScene } from "./service";
import {
  emptyTimelineSettings,
  isTrackMuted,
  type TimelineSettings,
  validateTimelineSettings,
} from "./timeline-settings";
import {
  planTimelineTransitions,
  sceneStartSecondsOnFinishedTimeline,
} from "./timeline-transitions";

const MAX_SCENES = 50;
const TRANSITIONS = new Set(["cut", "fade", "dissolve", "wipe-left", "wipe-right"]);

function cloneScene(scene: VideoScene, patch: Partial<VideoScene> = {}): VideoScene {
  return {
    ...scene,
    captionCues: scene.captionCues.map((cue) => ({ ...cue })),
    ...patch,
  };
}

/** Splits one scene into two at a relative time (seconds from scene start). */
export function splitVideoScene(scenes: VideoScene[], index: number, atSeconds: number): VideoScene[] {
  const scene = scenes[index];
  if (!scene) throw new Error("Choose a storyboard scene to split.");
  if (scenes.length >= MAX_SCENES) throw new Error(`A video storyboard can contain no more than ${MAX_SCENES} scenes.`);
  if (!Number.isFinite(atSeconds) || atSeconds <= 0 || atSeconds >= scene.durationSeconds) {
    throw new Error("Split time must fall inside the scene duration.");
  }
  const leftDuration = Math.max(1, Math.round(atSeconds));
  const rightDuration = Math.max(1, scene.durationSeconds - leftDuration);
  if (leftDuration + rightDuration > scene.durationSeconds + 1) {
    throw new Error("Split produced invalid scene durations.");
  }
  const leftCues = scene.captionCues.filter((cue) => cue.endSeconds <= leftDuration).map((cue) => ({ ...cue }));
  const rightCues = scene.captionCues
    .filter((cue) => cue.startSeconds >= leftDuration)
    .map((cue) => ({
      ...cue,
      startSeconds: Number((cue.startSeconds - leftDuration).toFixed(3)),
      endSeconds: Number((cue.endSeconds - leftDuration).toFixed(3)),
    }))
    .filter((cue) => cue.endSeconds > cue.startSeconds && cue.endSeconds <= rightDuration);

  const left = cloneScene(scene, {
    title: `${scene.title.slice(0, 110)} (A)`.slice(0, 120),
    durationSeconds: leftDuration,
    captionCues: leftCues,
    sourceEndSeconds: scene.sourceEndSeconds === null
      ? (scene.sourceStartSeconds + leftDuration)
      : Math.min(scene.sourceEndSeconds, scene.sourceStartSeconds + leftDuration),
  });
  const rightStart = scene.sourceStartSeconds + leftDuration;
  const right = cloneScene(scene, {
    title: `${scene.title.slice(0, 110)} (B)`.slice(0, 120),
    durationSeconds: rightDuration,
    captionCues: rightCues,
    sourceStartSeconds: Number(rightStart.toFixed(3)),
    sourceEndSeconds: scene.sourceEndSeconds,
    transition: "cut",
  });
  return [...scenes.slice(0, index), left, right, ...scenes.slice(index + 1)];
}

/** Merges a scene with the next scene when both share compatible media references. */
export function mergeAdjacentVideoScenes(scenes: VideoScene[], index: number): VideoScene[] {
  const left = scenes[index];
  const right = scenes[index + 1];
  if (!left || !right) throw new Error("Choose a scene that has a following scene to merge.");
  if (left.assetReference !== right.assetReference) {
    throw new Error("Only adjacent scenes that share the same uploaded media can be merged.");
  }
  if (left.voiceoverAssetReference !== right.voiceoverAssetReference) {
    throw new Error("Adjacent scenes must share the same recorded voiceover reference to merge.");
  }
  const durationSeconds = left.durationSeconds + right.durationSeconds;
  if (durationSeconds > 1800) throw new Error("Merged scene cannot exceed 30 minutes.");
  const captionCues = [
    ...left.captionCues,
    ...right.captionCues.map((cue) => ({
      ...cue,
      startSeconds: Number((cue.startSeconds + left.durationSeconds).toFixed(3)),
      endSeconds: Number((cue.endSeconds + left.durationSeconds).toFixed(3)),
    })),
  ];
  const merged = cloneScene(left, {
    title: left.title.slice(0, 120),
    durationSeconds,
    narration: [left.narration, right.narration].filter(Boolean).join(" ").slice(0, 3000),
    visualDirection: [left.visualDirection, right.visualDirection].filter(Boolean).join(" ").slice(0, 1500),
    captionCues,
    sourceEndSeconds: right.sourceEndSeconds ?? left.sourceEndSeconds,
  });
  return [...scenes.slice(0, index), merged, ...scenes.slice(index + 2)];
}

export type TimelineTrackKind = "video" | "voiceover" | "music" | "caption" | "overlay";

export type TimelineClip = {
  id: string;
  track: TimelineTrackKind;
  sceneIndex: number | null;
  assetId: string;
  label: string;
  startSeconds: number;
  endSeconds: number;
  muted?: boolean;
  volume?: number;
};

export type EditableTimelineState = {
  tracks: TimelineTrackKind[];
  clips: TimelineClip[];
  totalSeconds: number;
  mutedTracks: TimelineTrackKind[];
  /** True when ops go beyond read-model construction (trim/ripple/mute applied). */
  editable: true;
};

/** Removes a scene and closes the gap (ripple delete). */
export function rippleDeleteVideoScene(scenes: VideoScene[], index: number): VideoScene[] {
  if (!scenes[index]) throw new Error("Choose a storyboard scene to delete.");
  if (scenes.length <= 1) throw new Error("Keep at least one scene on the timeline.");
  return [...scenes.slice(0, index), ...scenes.slice(index + 1)];
}

/**
 * Trims a scene's in/out relative to its source media.
 * Updates duration and caption cues that fall outside the new window.
 */
export function trimVideoScene(
  scenes: VideoScene[],
  index: number,
  input: { sourceStartSeconds?: number; sourceEndSeconds?: number | null; durationSeconds?: number },
): VideoScene[] {
  const scene = scenes[index];
  if (!scene) throw new Error("Choose a storyboard scene to trim.");
  const sourceStartSeconds = input.sourceStartSeconds === undefined
    ? scene.sourceStartSeconds
    : Number(input.sourceStartSeconds);
  if (!Number.isFinite(sourceStartSeconds) || sourceStartSeconds < 0) {
    throw new Error("Source start must be a non-negative number.");
  }
  const sourceEndSeconds = input.sourceEndSeconds === undefined
    ? scene.sourceEndSeconds
    : input.sourceEndSeconds;
  if (sourceEndSeconds !== null && sourceEndSeconds !== undefined) {
    if (!Number.isFinite(sourceEndSeconds) || sourceEndSeconds <= sourceStartSeconds) {
      throw new Error("Source end must be greater than source start.");
    }
  }
  let durationSeconds = input.durationSeconds === undefined ? scene.durationSeconds : Math.round(input.durationSeconds);
  if (sourceEndSeconds !== null && sourceEndSeconds !== undefined) {
    const fromSource = Math.max(1, Math.round(sourceEndSeconds - sourceStartSeconds));
    if (input.durationSeconds === undefined) durationSeconds = fromSource;
  }
  if (!Number.isFinite(durationSeconds) || durationSeconds < 1 || durationSeconds > 1800) {
    throw new Error("Trimmed duration must be between 1 and 1800 seconds.");
  }
  const captionCues = scene.captionCues
    .map((cue) => ({
      ...cue,
      startSeconds: Math.max(0, cue.startSeconds),
      endSeconds: Math.min(durationSeconds, cue.endSeconds),
    }))
    .filter((cue) => cue.endSeconds > cue.startSeconds);
  const next = cloneScene(scene, {
    sourceStartSeconds: Number(sourceStartSeconds.toFixed(3)),
    sourceEndSeconds: sourceEndSeconds === null || sourceEndSeconds === undefined
      ? null
      : Number(Number(sourceEndSeconds).toFixed(3)),
    durationSeconds,
    captionCues,
  });
  return [...scenes.slice(0, index), next, ...scenes.slice(index + 1)];
}

/** Reorders a scene to a new index (NLE lane rearrange). */
export function reorderVideoScene(scenes: VideoScene[], fromIndex: number, toIndex: number): VideoScene[] {
  if (!scenes[fromIndex]) throw new Error("Choose a scene to move.");
  if (toIndex < 0 || toIndex >= scenes.length) throw new Error("Destination index is out of range.");
  if (fromIndex === toIndex) return scenes;
  const next = [...scenes];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved!);
  return next;
}

/** Builds a multi-track timeline from storyboard scenes and project audio/branding choices. */
export function buildMultiTrackTimeline(input: {
  scenes: VideoScene[];
  musicAssetId?: string;
  logoAssetId?: string;
  mutedTracks?: TimelineTrackKind[];
  musicVolume?: number;
  /** When provided, overlay clip uses mixer window (preview ≡ FFmpeg). */
  timelineSettings?: TimelineSettings | null;
}): EditableTimelineState {
  const muted = new Set(input.mutedTracks || []);
  const clips: TimelineClip[] = [];
  const transitionPlan = planTimelineTransitions(input.scenes);
  const starts = sceneStartSecondsOnFinishedTimeline(input.scenes, transitionPlan);
  const finishedSeconds = transitionPlan.finishedDurationSeconds;
  input.scenes.forEach((scene, sceneIndex) => {
    const start = starts[sceneIndex] || 0;
    const end = Number((start + scene.durationSeconds).toFixed(3));
    if (scene.assetReference) {
      clips.push({
        id: `video-${sceneIndex}`,
        track: "video",
        sceneIndex,
        assetId: scene.assetReference,
        label: scene.title || `Scene ${sceneIndex + 1}`,
        startSeconds: start,
        endSeconds: end,
        muted: muted.has("video"),
        volume: scene.sourceAudioEnabled ? scene.sourceAudioVolume : 0,
      });
    }
    if (scene.voiceoverAssetReference) {
      clips.push({
        id: `voice-${sceneIndex}`,
        track: "voiceover",
        sceneIndex,
        assetId: scene.voiceoverAssetReference,
        label: `${scene.title || `Scene ${sceneIndex + 1}`} voice`,
        startSeconds: start,
        endSeconds: end,
        muted: muted.has("voiceover"),
        volume: 1,
      });
    }
    for (const [cueIndex, cue] of scene.captionCues.entries()) {
      clips.push({
        id: `caption-${sceneIndex}-${cueIndex}`,
        track: "caption",
        sceneIndex,
        assetId: "",
        label: cue.text.slice(0, 80),
        startSeconds: Number((start + cue.startSeconds).toFixed(3)),
        endSeconds: Number((start + cue.endSeconds).toFixed(3)),
        muted: muted.has("caption"),
      });
    }
  });
  if (input.musicAssetId) {
    clips.push({
      id: "music-0",
      track: "music",
      sceneIndex: null,
      assetId: input.musicAssetId,
      label: "Music bed",
      startSeconds: 0,
      endSeconds: finishedSeconds,
      muted: muted.has("music"),
      volume: input.musicVolume ?? 0.2,
    });
  }
  if (input.logoAssetId) {
    const overlay = input.timelineSettings?.overlay || emptyTimelineSettings().overlay;
    const overlayStart = Math.max(0, overlay.startSeconds);
    const overlayEnd = Math.min(finishedSeconds, Math.max(overlayStart + 0.1, overlay.endSeconds));
    clips.push({
      id: "overlay-logo",
      track: "overlay",
      sceneIndex: null,
      assetId: input.logoAssetId,
      label: "Brand logo",
      startSeconds: overlayStart,
      endSeconds: overlayEnd,
      muted: muted.has("overlay"),
    });
  }
  return {
    tracks: ["video", "voiceover", "music", "caption", "overlay"],
    clips,
    totalSeconds: finishedSeconds,
    mutedTracks: [...muted],
    editable: true,
  };
}

/** Toggle mute for an entire track kind (NLE mixer). */
export function toggleTimelineTrackMute(
  timeline: EditableTimelineState,
  track: TimelineTrackKind,
): EditableTimelineState {
  const muted = new Set(timeline.mutedTracks);
  if (muted.has(track)) muted.delete(track);
  else muted.add(track);
  return {
    ...timeline,
    mutedTracks: [...muted],
    clips: timeline.clips.map((clip) => (
      clip.track === track ? { ...clip, muted: muted.has(track) } : clip
    )),
  };
}

/** Set scene transition (cut / fade / dissolve / wipe-*). Stored value is what FFmpeg preview+render share. */
export function setSceneTransition(
  scenes: VideoScene[],
  index: number,
  transition: string,
): VideoScene[] {
  const scene = scenes[index];
  if (!scene) throw new Error("Choose a scene to set a transition.");
  const normalized = transition === "wipeleft" ? "wipe-left" : transition === "wiperight" ? "wipe-right" : transition;
  if (!TRANSITIONS.has(normalized)) {
    throw new Error("Transition must be cut, fade, dissolve, wipe-left, or wipe-right.");
  }
  return [...scenes.slice(0, index), cloneScene(scene, { transition: normalized }), ...scenes.slice(index + 1)];
}

/** Seek helpers shared by preview player + timeline ruler. */
export function clampPlayheadSeconds(seconds: number, totalSeconds: number): number {
  if (!Number.isFinite(seconds) || !Number.isFinite(totalSeconds)) return 0;
  return Number(Math.min(Math.max(0, totalSeconds), Math.max(0, seconds)).toFixed(3));
}

export function playheadFromClickRatio(ratio: number, totalSeconds: number): number {
  return clampPlayheadSeconds(Math.min(1, Math.max(0, ratio)) * Math.max(0, totalSeconds), totalSeconds);
}

/** Find which scene owns a playhead time on the finished (post-xfade) timeline. */
export function sceneIndexAtPlayhead(scenes: VideoScene[], playheadSeconds: number): number {
  if (!scenes.length) return 0;
  const plan = planTimelineTransitions(scenes);
  const starts = sceneStartSecondsOnFinishedTimeline(scenes, plan);
  for (let index = 0; index < scenes.length; index += 1) {
    const start = starts[index] || 0;
    const end = start + scenes[index]!.durationSeconds;
    if (playheadSeconds < end || index === scenes.length - 1) return index;
  }
  return 0;
}

/** Snap playhead to the nearest scene start on the finished timeline. */
export function snapPlayheadToNearestSceneStart(scenes: VideoScene[], playheadSeconds: number): number {
  if (!scenes.length) return 0;
  const plan = planTimelineTransitions(scenes);
  const starts = sceneStartSecondsOnFinishedTimeline(scenes, plan);
  let best = starts[0] || 0;
  let bestDist = Math.abs(playheadSeconds - best);
  for (const start of starts) {
    const dist = Math.abs(playheadSeconds - start);
    if (dist < bestDist) {
      best = start;
      bestDist = dist;
    }
  }
  return clampPlayheadSeconds(best, plan.finishedDurationSeconds);
}

/** Edit a single caption cue on a scene (subtitle track editing). */
export function updateSceneCaptionCue(
  scenes: VideoScene[],
  sceneIndex: number,
  cueIndex: number,
  patch: Partial<{ startSeconds: number; endSeconds: number; text: string }>,
): VideoScene[] {
  const scene = scenes[sceneIndex];
  if (!scene) throw new Error("Choose a scene for caption editing.");
  const cue = scene.captionCues[cueIndex];
  if (!cue) throw new Error("Choose a caption cue to edit.");
  const nextCue = {
    startSeconds: patch.startSeconds === undefined ? cue.startSeconds : Number(patch.startSeconds),
    endSeconds: patch.endSeconds === undefined ? cue.endSeconds : Number(patch.endSeconds),
    text: patch.text === undefined ? cue.text : String(patch.text).slice(0, 500),
  };
  if (!Number.isFinite(nextCue.startSeconds) || !Number.isFinite(nextCue.endSeconds) || nextCue.endSeconds <= nextCue.startSeconds) {
    throw new Error("Caption cue times must be valid and end after start.");
  }
  if (nextCue.startSeconds < 0 || nextCue.endSeconds > scene.durationSeconds + 0.05) {
    throw new Error("Caption cue must stay inside the scene duration.");
  }
  const captionCues = scene.captionCues.map((item, index) => (index === cueIndex ? nextCue : item));
  return [...scenes.slice(0, sceneIndex), cloneScene(scene, { captionCues }), ...scenes.slice(sceneIndex + 1)];
}

/** Apply mixer mute/volume state into persisted timeline settings. */
export function applyMixerToTimelineSettings(
  current: TimelineSettings | null | undefined,
  patch: Partial<TimelineSettings> & { mutedTracks?: TimelineTrackKind[] },
): TimelineSettings {
  const base = validateTimelineSettings(current || emptyTimelineSettings());
  return validateTimelineSettings({
    ...base,
    ...patch,
    trackVolumes: { ...base.trackVolumes, ...(patch.trackVolumes || {}) },
    overlay: { ...base.overlay, ...(patch.overlay || {}) },
    mutedTracks: patch.mutedTracks ?? base.mutedTracks,
  });
}

/**
 * Project patch derived from timeline settings so conventional render matches the mixer.
 * Does not invent media — only volumes, mute, overlay window, and subtitle enable.
 */
export function projectPatchFromTimelineSettings(settings: TimelineSettings): {
  musicVolume: number;
  voiceoverVolume: number;
  voiceoverEnabled: boolean;
  subtitlesEnabled: boolean | null;
  overlay: TimelineSettings["overlay"];
  muteMusic: boolean;
  muteVoiceover: boolean;
  muteSourceAudio: boolean;
  muteCaptions: boolean;
  muteOverlay: boolean;
} {
  return {
    musicVolume: isTrackMuted(settings, "music") ? 0 : settings.trackVolumes.music,
    voiceoverVolume: isTrackMuted(settings, "voiceover") ? 0 : settings.trackVolumes.voiceover,
    voiceoverEnabled: !isTrackMuted(settings, "voiceover"),
    subtitlesEnabled: settings.captionsFollowMute && isTrackMuted(settings, "caption") ? false : null,
    overlay: settings.overlay,
    muteMusic: isTrackMuted(settings, "music"),
    muteVoiceover: isTrackMuted(settings, "voiceover"),
    muteSourceAudio: isTrackMuted(settings, "video"),
    muteCaptions: settings.captionsFollowMute && isTrackMuted(settings, "caption"),
    muteOverlay: isTrackMuted(settings, "overlay"),
  };
}

/** Snapshot used by undo stacks / recovery — scenes + timeline mixer only. */
export type TimelineEditSnapshot = {
  scenes: VideoScene[];
  timelineSettings: TimelineSettings;
};

export function createTimelineSnapshot(scenes: VideoScene[], timelineSettings: TimelineSettings): TimelineEditSnapshot {
  return {
    scenes: scenes.map((scene) => cloneScene(scene)),
    timelineSettings: validateTimelineSettings(timelineSettings),
  };
}
