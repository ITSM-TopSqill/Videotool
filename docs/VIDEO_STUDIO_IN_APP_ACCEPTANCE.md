# Video Studio in-app acceptance (Phase 5)

**Status:** Checklist ready. **Blocked** for live AI steps until an owned Wan worker host is running with weights and `VIDEO_AI_PROVIDER_APPROVED=true`.  
**A40 pilot is reference evidence only.** L40 is **not** required. No GPU rental is implied by this document.

## Preconditions (all required)

1. `OWNED_INFERENCE_WORKER_URL` + `OWNED_INFERENCE_WORKER_TOKEN` (≥24 chars) set **server-side only**.
2. `VIDEO_AI_PROVIDER=owned` (or leave unset when URL+token are present — registry prefers owned).
3. Explicit `VIDEO_AI_PROVIDER_APPROVED=true` after spend/host approval.
4. Worker health: `GET /health` shows CUDA + weights + `INFERENCE_APPROVED` when ready.
5. App video-generation worker process running (`workers/video-generation-worker.ts`).
6. Browser must **never** receive worker tokens or RunPod keys.

## Workflow

1. Sign in.
2. Open Video Studio.
3. **Media Library**: search/filter, multi-select assets, assign roles, preview.
4. Describe idea → **Analyze media** (honest/manual) → **Improve my prompt** (edit drafts).
5. Select a **production type**.
6. **Build production plan** (media-aware) → edit brief/script/storyboard/scene assets.
7. Choose quality preference; read native vs upscale disclosure.
8. Apply the plan; save; reload; confirm asset refs persist.
9. Select **Text-to-Video** or **Image-to-Video** where appropriate.
8. Submit a genuine AI generation job (not conventional FFmpeg prepare/export).
9. Observe actual progress updates from the provider poll loop.
10. Cancel and retry a test job.
11. Inspect the generated video (category scorecard).
12. Confirm import into the shared asset library with checksum.
13. Reload the project and verify persistence.
14. Edit on the multitrack timeline.
15. Export and download the final video.
16. Verify tenant isolation and credit accounting.

Also test each production workflow independently.
## Honesty rules

- Conventional prepare/export success ≠ AI generation success.
- Standalone Pod pilot MP4s ≠ in-app product verification.
- Unsupported modes (V2V generative, ASR highlights, presenters, etc.) must remain capability-gated and labeled honestly.
- Duration target for Wan TI2V-5B first bar: **≤5 s** (`maxDurationSeconds: 5`); do not promise 10 s on this checkpoint.

## Media kit acceptance (no-cost; implemented in app)

| Step | Result |
| --- | --- |
| Existing `/assets` library multi-select + roles + preview + sort + upload-into-kit | Wired in Video Studio |
| Analyze media (honest/manual) | Wired — `automatedVisionAvailable: false` |
| Improve my prompt (editable versions) | Wired — structured templates labeled not AI; optional local Ollama only |
| Media-aware production plan + scene assets + generation status | Wired |
| Native / intermediate / upscale / final-export disclosure | Wired (Wan A40 704×1280 reference) |
| Fixture tests (ownership, planner, quality, kit persist, duration fit) | Pass |
| Live AI generation after this journey | Still blocked — needs worker host + approval |

Blocker register: `docs/VIDEO_BLOCKER_REGISTER.md`.

## Current result

| Step | Result |
| --- | --- |
| Code path wired | Yes |
| Media Library → plan journey (no GPU) | Implemented in app; unit fixtures pass |
| Live host + approval | No — waiting explicit authorization |
| Professional quality | Not verified |
