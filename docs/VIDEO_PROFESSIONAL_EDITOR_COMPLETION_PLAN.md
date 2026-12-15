# Professional Editor Completion Plan

**Date:** 26 November 2026  
**Audit:** `editing.ts`, `scenes.ts`, `video-studio.tsx`, `ffmpeg-renderer.ts`, `save-concurrency.ts`, versions API.

## What already works

| Feature | Status | Notes |
| --- | --- | --- |
| Scene list / reorder / duplicate / remove | VERIFIED WORKING (logic) | `scenes.ts` |
| Split / merge adjacent | IMPLEMENTED BUT UNVERIFIED | `editing.ts` |
| Fit durations to target | IMPLEMENTED BUT UNVERIFIED | |
| Script → narration apply | IMPLEMENTED BUT UNVERIFIED | |
| Caption cues → SRT/VTT | IMPLEMENTED BUT UNVERIFIED | |
| Brand overlay on export | IMPLEMENTED BUT UNVERIFIED | FFmpeg drawtext |
| Audio mix (VO + music) on export | IMPLEMENTED BUT UNVERIFIED | `buildAudioMixGraph` |
| Autosave concurrency guard | IMPLEMENTED BUT UNVERIFIED | `save-concurrency.ts` |
| Version history list/restore | VERIFIED WORKING (PG tests) | |
| Aspect / resolution on project | IMPLEMENTED BUT UNVERIFIED | |
| Delivery presets | IN DEVELOPMENT | |
| Multi-track timeline | IMPLEMENTED BUT UNVERIFIED **read-model** | Not lane editing |

## Gaps vs professional editor

| Feature | Status | Plan |
| --- | --- | --- |
| True multitrack lane editing | NOT STARTED | Persist tracks; drag clips across lanes |
| Independent narration/music/subtitle tracks | PARTIAL | Settings exist; not first-class timeline clips |
| Transitions beyond cut/fade metadata | IN DEVELOPMENT | Metadata only; limited FFmpeg |
| Layers / overlays / picture-in-picture | NOT STARTED | |
| Text / title animation | NOT STARTED | Static brand/captions only |
| Live preview scrubber with AV sync | IN DEVELOPMENT | Preview limited |
| Undo / redo stack | NOT STARTED | Version restore ≠ interactive undo |
| Scene regeneration UX | IN DEVELOPMENT | Metadata + gated jobs |
| Project recovery after crash | PARTIAL | Versions + autosave; needs op journal |
| Export preset gallery (platform packs) | IN DEVELOPMENT | Expand delivery-presets |

## Implementation sequence (editor)

1. Persist explicit track model in project JSON (non-breaking).  
2. UI lane editor over existing scenes.  
3. Undo/redo command stack.  
4. Preview pipeline improvements.  
5. Overlay/PiP + richer transitions.  
6. Export preset completeness.

**Effort:** 20–40 eng-days.  
**Honesty:** Do not market “professional NLE” until lane editing is VERIFIED WORKING.
