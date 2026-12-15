/**
 * Persisted NLE timeline mixer / overlay settings (stored in presenterSettings.timelineSettings).
 * Muted tracks and overlay windows must flow into FFmpeg assembly.
 */

import type { TimelineTrackKind } from "./editing";
import { validateKeyframeList, type TimelineKeyframe } from "./keyframes";

export const TIMELINE_TRACKS: TimelineTrackKind[] = ["video", "voiceover", "music", "caption", "overlay"];

export type SceneTransitionKind = "cut" | "fade" | "dissolve" | "wipe-left" | "wipe-right";

export type OverlayWindow = {
  /** Absolute seconds on the finished timeline. */
  startSeconds: number;
  endSeconds: number;
  position: "top-right" | "bottom-right" | "top-left" | "bottom-left";
};

export type TimelineSettings = {
  mutedTracks: TimelineTrackKind[];
  /** Master volumes 0–1 for mixer lanes (video = source clip audio). */
  trackVolumes: {
    video: number;
    voiceover: number;
    music: number;
  };
  overlay: OverlayWindow;
  /** Default transition applied when adding scenes (per-scene transition still authoritative). */
  defaultTransition: SceneTransitionKind;
  /** When true, muted caption track skips burned-in captions at render. */
  captionsFollowMute: boolean;
  /** Timeline zoom factor persisted for UI restore (1–4). */
  zoom: number;
  /** Animated property keyframes shared by preview + render evaluation. */
  keyframes: TimelineKeyframe[];
};

export const DEFAULT_TIMELINE_SETTINGS: TimelineSettings = {
  mutedTracks: [],
  trackVolumes: { video: 0.75, voiceover: 1, music: 0.2 },
  overlay: { startSeconds: 0, endSeconds: 3, position: "bottom-right" },
  defaultTransition: "cut",
  captionsFollowMute: true,
  zoom: 1,
  keyframes: [],
};

export function normalizeSceneTransition(raw: string | undefined | null): SceneTransitionKind {
  if (raw === "fade" || raw === "dissolve" || raw === "wipe-left" || raw === "wipe-right" || raw === "cut") return raw;
  if (raw === "wipeleft") return "wipe-left";
  if (raw === "wiperight") return "wipe-right";
  return "cut";
}

function bounded(value: unknown, label: string, min: number, max: number, fallback: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function validateTimelineSettings(raw: unknown): TimelineSettings {
  if (raw === undefined || raw === null || raw === "") {
    return {
      ...DEFAULT_TIMELINE_SETTINGS,
      mutedTracks: [],
      trackVolumes: { ...DEFAULT_TIMELINE_SETTINGS.trackVolumes },
      overlay: { ...DEFAULT_TIMELINE_SETTINGS.overlay },
    };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) throw new Error("Timeline settings must be an object.");
  const input = raw as Record<string, unknown>;
  const mutedRaw = input.mutedTracks === undefined ? [] : input.mutedTracks;
  if (!Array.isArray(mutedRaw) || mutedRaw.length > 8) throw new Error("Muted tracks list is invalid.");
  const mutedTracks = [...new Set(mutedRaw.map((track) => {
    if (typeof track !== "string" || !TIMELINE_TRACKS.includes(track as TimelineTrackKind)) {
      throw new Error(`Unknown timeline track: ${String(track)}`);
    }
    return track as TimelineTrackKind;
  }))];
  const volumesRaw = (input.trackVolumes && typeof input.trackVolumes === "object" && !Array.isArray(input.trackVolumes))
    ? input.trackVolumes as Record<string, unknown>
    : {};
  const overlayRaw = (input.overlay && typeof input.overlay === "object" && !Array.isArray(input.overlay))
    ? input.overlay as Record<string, unknown>
    : {};
  const startSeconds = bounded(overlayRaw.startSeconds, "Overlay start", 0, 1800, 0);
  let endSeconds = bounded(overlayRaw.endSeconds, "Overlay end", 0.1, 1800, 3);
  if (endSeconds <= startSeconds) endSeconds = Math.min(1800, startSeconds + 1);
  const positionRaw = typeof overlayRaw.position === "string" ? overlayRaw.position : "bottom-right";
  const position = (["top-right", "bottom-right", "top-left", "bottom-left"] as const).includes(positionRaw as OverlayWindow["position"])
    ? positionRaw as OverlayWindow["position"]
    : "bottom-right";
  const defaultTransition = normalizeSceneTransition(typeof input.defaultTransition === "string" ? input.defaultTransition : "cut");
  return {
    mutedTracks,
    trackVolumes: {
      video: bounded(volumesRaw.video, "Video track volume", 0, 1, 0.75),
      voiceover: bounded(volumesRaw.voiceover, "Voiceover track volume", 0, 1, 1),
      music: bounded(volumesRaw.music, "Music track volume", 0, 1, 0.2),
    },
    overlay: { startSeconds, endSeconds, position },
    defaultTransition,
    captionsFollowMute: input.captionsFollowMute === false ? false : true,
    zoom: bounded(input.zoom, "Timeline zoom", 1, 4, 1),
    keyframes: validateKeyframeList(input.keyframes),
  };
}

export function emptyTimelineSettings(): TimelineSettings {
  return validateTimelineSettings(null);
}

export function isTrackMuted(settings: TimelineSettings, track: TimelineTrackKind): boolean {
  return settings.mutedTracks.includes(track);
}
