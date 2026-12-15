/**
 * Undo/redo stack for timeline operations (scenes + mixer settings).
 * Pure helpers — UI owns React state; tests assert stack semantics.
 */

import type { VideoScene } from "./service";
import {
  createTimelineSnapshot,
  type TimelineEditSnapshot,
} from "./editing";
import { validateTimelineSettings, type TimelineSettings } from "./timeline-settings";

export type TimelineHistoryState = {
  past: TimelineEditSnapshot[];
  present: TimelineEditSnapshot;
  future: TimelineEditSnapshot[];
};

const MAX_STACK = 40;

export function createTimelineHistory(
  scenes: VideoScene[],
  timelineSettings: TimelineSettings,
): TimelineHistoryState {
  return {
    past: [],
    present: createTimelineSnapshot(scenes, timelineSettings),
    future: [],
  };
}

export function pushTimelineHistory(
  state: TimelineHistoryState,
  next: TimelineEditSnapshot,
): TimelineHistoryState {
  const present = createTimelineSnapshot(next.scenes, next.timelineSettings);
  const same =
    JSON.stringify(state.present.scenes) === JSON.stringify(present.scenes)
    && JSON.stringify(state.present.timelineSettings) === JSON.stringify(present.timelineSettings);
  if (same) return state;
  return {
    past: [...state.past.slice(-(MAX_STACK - 1)), state.present],
    present,
    future: [],
  };
}

export function undoTimelineHistory(state: TimelineHistoryState): TimelineHistoryState {
  const previous = state.past[state.past.length - 1];
  if (!previous) return state;
  return {
    past: state.past.slice(0, -1),
    present: previous,
    future: [state.present, ...state.future].slice(0, MAX_STACK),
  };
}

export function redoTimelineHistory(state: TimelineHistoryState): TimelineHistoryState {
  const next = state.future[0];
  if (!next) return state;
  return {
    past: [...state.past, state.present].slice(-MAX_STACK),
    present: next,
    future: state.future.slice(1),
  };
}

export function canUndoTimeline(state: TimelineHistoryState) {
  return state.past.length > 0;
}

export function canRedoTimeline(state: TimelineHistoryState) {
  return state.future.length > 0;
}

export function replacePresentTimelineSettings(
  state: TimelineHistoryState,
  timelineSettings: TimelineSettings,
): TimelineHistoryState {
  return pushTimelineHistory(state, {
    scenes: state.present.scenes,
    timelineSettings: validateTimelineSettings(timelineSettings),
  });
}
