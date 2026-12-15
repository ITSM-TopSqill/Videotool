# Video Studio blocker register

**Updated:** 26 November 2026  
**Phase:** Video-only · **Spend policy:** no new GPU / Pods / paid APIs / weight downloads  
**Reference hardware:** A40 pilot evidence (preserved). L40 not required.

Status key: `open` · `in_progress` · `resolved_no_cost` · `gated_spend_or_approval` · `accepted_limitation`

| ID | Blocker | Root cause | Relevant files / APIs | Required fix | No-cost? | Status | Verification | Remaining dependency |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B01 | Media kit incomplete vs full library UX | Sort/upload-in-panel/thumbs/replace not in kit panel | `video-studio.tsx`, `media-assets.ts`, `GET/POST …/assets` | Sort, upload into kit, remove/replace, image thumbs | Yes | resolved_no_cost | Unit fixtures + code path | Browser E2E |
| B02 | Cross-tenant kit asset refs | Kit IDs previously not all ownership-checked on save | `service.ts` saveVideoProject | Reject missing workspace assets | Yes | resolved_no_cost | Fixture + save guard | — |
| B03 | Prompt “AI” honesty | Deterministic templates looked like AI | `prompt-enhancement.ts`, `prompt-enhance` route, UI | Label structured drafts; optional local Ollama only when configured | Yes | resolved_no_cost | Fixture source field | Live Ollama optional |
| B04 | No real LLM for enhance | No free cloud text; Ollama optional | `features/ai-text/providers.ts` | Adapter + honest unavailable + template path | Yes | resolved_no_cost | Provider resolve tests | User-local Ollama |
| B05 | Automated media vision | No approved vision model | `media-understanding.ts`, `media-analyze` | Keep honest metadata/manual | Yes (honesty) | accepted_limitation | `automatedVisionAvailable: false` | Approved analyzer |
| B06 | Planner scenes lack generation status | Plan model omitted job status | `production-planner.ts`, `service.ts` VideoScene | Status + engine + prompt fields; persist | Yes | resolved_no_cost | Planner + validate fixtures | Live per-scene GPU jobs |
| B07 | Per-scene AI regenerate | Jobs are project-level; GPU gated | `generation-jobs.ts` | Status UX + unavailable regen message | Partial | gated_spend_or_approval | Status fields only | Worker + approval |
| B08 | Scene duration vs project duration | Sum can diverge after edits | `scenes.ts`, UI | Fit-to-duration helper + UI | Yes | resolved_no_cost | Unit test | — |
| B09 | Live generative T2V/I2V | A40 Secure stock Out after Stages 3–5 approval | owned-wan adapter, `/video-ai/status` | Re-check stock; create Pod + worker when available | No (live) | gated_spend_or_approval | Stock read Out; $0 create | A40 stock + worker host + env |
| B10 | V2V generative / animation / lip-sync / dubbing / avatar | No adapters with weights | `capability-registry.ts` | Honest unavailable records | Yes (honesty) | gated_spend_or_approval | Registry fixtures | Models + approval |
| B11 | ASR highlights / TTS | Live models/hosts | `ai-asr`, `ai-speech`, diarization fixtures | Fixture path ready; live Whisper/Azure still gated | Partial | gated_spend_or_approval | Fixture unit tests pass | Real ASR/TTS host or keys |
| B12 | Native 4K AI claim risk | Wan native ≠ 4K | `quality-recommendations.ts` | Disclose native/intermediate/upscale/export | Yes | resolved_no_cost | Quality fixtures | Real AI 4K model |
| B13 | Export dim check shared helper unused | Inline ffprobe check only | `ffmpeg-renderer.ts` | Use `validateExportDimensions` | Yes | resolved_no_cost | Unit + renderer path | Local FFmpeg |
| B14 | Professional quality unverified | A40 pilot ≠ quality acceptance | `VIDEO_AI_QUALITY_ACCEPTANCE.md` | Scorecard only until approved run | No | gated_spend_or_approval | Pilot evidence preserved | Authorized quality run |
| B15 | Browser in-app AI E2E | No live worker in env | acceptance docs | Checklist ready | No | gated_spend_or_approval | — | Host + approval |
| B16 | Editor multi-track is read-model | Not full NLE lane editing | `editing.ts`, `timeline-settings.ts`, `waveform.ts`, `keyframes.ts`, ffmpeg mixer | Mute/volume/overlay/captions/keyframes/zoom persist + affect render; waveform scrub; draft recovery | Partial | resolved_no_cost | nle-media-qc-regression + nocost tests | Multi-layer video stacks / bezier curves / true xfade overlap still open |
| B17 | Nine categories / nine modes | Must not regress | categories, modes, templates | Preserve; fixture audit | Yes | resolved_no_cost | planner tests | — |
| B18 | No shared Production Engine / per-category status machine | Categories were catalog+planner only | `production-engine.ts`, `category-workflows.ts`, `job-capability-routing.ts`, `reference-packs.ts` | Stage 1 engine + Stage 2 persistence/routing/panels | Yes (Stages 1–2) | resolved_no_cost | stage2 + engine unit tests | Stages 3–5 gated; 6–10 open |
| B19 | Category Verified/Quality status premature risk | UI/planner could be over-claimed | status enum in workflows | Keep active eight `in_development` until exercised | Yes | resolved_no_cost | status summary asserts | Live category E2E |
| B20 | Animation in active pro scope | Dedicated pipeline missing | categories/workflows | Mark **DEFERRED**; preserve code | Yes | resolved_no_cost | status=deferred + UI label | Future animation programme |
| B21 | Eight-category professional completion | Gaps across AI/editor/QA/security | roadmap package | Stages 1–10; Stage 1 no-cost first | Partial | open | Audit docs published | Funding + adapters for Stages 3–5 |

## Resolved this sprint (no spend)

- B01 media kit UX gaps (sort, upload-into-kit, remove, thumbs)
- B02 ownership on all referenced kit assets
- B03/B04 honest prompt enhancement source labeling + Ollama adapter path
- B06/B08 scene status fields + duration fit helper
- B12/B13 quality layer disclosure + shared export dimension validation

## Explicitly not claimed working

Live AI video generation, automated vision, paid LLM enhance, ASR/TTS/avatar/lip-sync/dubbing, native AI 4K, professional quality, browser E2E against a GPU worker.
