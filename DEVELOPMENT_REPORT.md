# Development Report

## OpenArt-like shell + playable stage (27 November 2026) — $0 spend

- Always-on program monitor + Play/Pause/Stop + timeline (Create forms scroll under the stage — never replace it).
- Composition preview from storyboard scene media; Export MP4 toggle when a render exists.
- Left nav: Tools modalities, Assets (Director Projects, Brand kit, Libraries), Inspire (Templates, Chat).
- Templates seed Create; Brand kit cards wire logo/color; Chat routes intents locally (no fake generative success).
- Click inspector storyboard scene → seek playhead + highlight active scene.

## Full-app OpenArt-like UI rebuild (27 November 2026) — $0 spend

- Global `oa-studio.css` + dark DM Sans theme from login through dashboard.
- Auth: login / register / forgot / reset / onboarding restyled.
- App shell: OpenArt-style left Tools/Assets/Inspire rail, top bar, empty canvas home.
- Workspaces + Director Projects lists restyled; Video Studio tokens aligned (lime/hot accents).

## OpenArt-like studio shell + playable canvas (27 November 2026) — $0 spend

- Always-on program monitor + Play/Pause/Stop/Prev/Next; storyboard composition preview + Export MP4 toggle.
- Left nav: Tools (Video/Image/Audio/Character/World) · Assets (Director Projects, Brand kit, Libraries) · Inspire (Templates, Chat).
- Templates category grid seeds Create; Brand kit cards; Director Projects library; Chat intent routing (local).
- Image/Audio/Character/World tool cards (conventional + gated AI honesty).
- Timeline scrub + inspector scene click seeks active media. No unpaid GPU.

## Professional Video Editor hub + libraries (27 November 2026) — $0 spend

- Create hub modes: Text / Script / Images / Video-to-Video (+ More for advanced).
- Libraries rail: Avatars, Images, Voices, Videos (curated catalogs + workspace uploads).
- Create card above the fold (preview compact); empty preview uses real Prepare/Save/Export buttons.
- Avatar → presenter pack + optional portrait PiP; lip-sync/TTS remain gated. Voice presets + recorded audio assign.
- Conventional FFmpeg path only — no new GPU spend.

## Video Studio Create UX cleanup (27 November 2026) — $0 spend

- Create nav is a single 3-step card: Prepare → Save → Export (disabled reasons shown).
- Media kit / planner / mode tools moved to Media library; research stays on Research.
- Status strip collapsed; empty preview shows the three steps. AI Generate removed from primary toolbar (still unavailable).

## Human Layer C review + conventional edit polish (27 November 2026) — $0 spend

- **Human review (no GPU):** Care-session Wan T2V + I2V inspected via frame samples; Layer C reviews persisted under `.local-media/video-acceptance/layer-c-reviews/` (`wan-a40-care-t2v`, `wan-a40-care-i2v`). Sample-scoped Quality Verified only — **not** category-wide.
- **Worker still unavailable:** `OWNED_INFERENCE_WORKER_URL` / approval unset; **no Pod**.
- Editing: `buildMultiTrackTimeline` uses finished (post-xfade) duration + overlay window from `timelineSettings`; UI passes settings; playhead snap-to-scene; overlay ghost preview≡FFmpeg; kit→scenes + caption seed helpers (`production-edit-helpers.ts`); readiness strip while generative path blocked.
- Tests: `video-production-edit-helpers.test.ts`.

## Layer C in-app review + QC hash binding + worker readiness (26 November 2026) — $0 GPU

- In-app **Layer C review** nav: plays genuine Wan care samples, shows SHA-256 + Layer A/B, checklist pass/fail/not_evaluated, requires reviewer + evidence + decision.
- Persist reviews under `.local-media/video-qc/{org}/{ws}/{sha256}.json`; hash mismatch invalidates Quality Verified.
- Fixture media permanently ineligible; incomplete/failed reviews cannot unlock QUALITY VERIFIED.
- Preview parity helpers for overlay/music keyframes; multi-xfade duration regression tests.
- Owned worker readiness (`owned-worker-readiness.ts`, `docs/OWNED_WAN_WORKER_SETUP.md`); generation jobs refuse owned path when URL/approval missing.
- **No Pod created.** No sample auto-approved. Human review still required for QUALITY VERIFIED.

## Overlay keyframes + true xfade + Wan Layer C packets (26 November 2026) — $0 new GPU

- **A40 Secure:** CUDA **13.2 Low** @ **$0.59/hr**. Balance **$9.309**. **No new Pod** — `OWNED_INFERENCE_WORKER_URL` / `VIDEO_AI_PROVIDER_APPROVED` unset; new generation would require full worker bootstrap.
- FFmpeg: logo `overlay-logo` **opacity** (geq) + **positionX/Y** keyframes; dissolve/wipe use overlapping **xfade** with shared finished duration for video+audio (`timeline-transitions.ts`).
- Layer C: `layer-c-review.ts` + packets for genuine care-session Wan T2V/I2V (`wan-layer-c-review-packets.json`). Human gates **awaiting_human** — **not** QUALITY VERIFIED.
- Tests: `video-xfade-keyframes-layerc.test.ts` + prior NLE/QC suites pass.

## Professional NLE + media QC increment (26 November 2026) — A40 Secure Low, $0 spend

- **A40 Secure:** CUDA 13.2 stock **Low** @ **$0.59/hr** (12.8/13.0 Out). **No Pod created.**
- Timeline: waveform peaks API + scrub; playhead↔export preview seek sync; zoom persistence; music volume keyframes → FFmpeg `volume=…:eval=frame`; dissolve/wipe transitions (duration-preserving); undo/redo history helpers.
- Export probe Layers **A** (technical) / **B** (AV signals: black/freeze/silence/clip/sync) / **C** (human not_evaluated). Scorecards never Quality Verified from metadata alone.
- Eight-category criteria matrix (`category-criteria.ts`): automated / human_reviewed / not_implemented / blocked_ai per category.
- Tests: `video-nle-media-qc-regression.test.ts` + updated nocost suite. Fixture lavfi media labeled honestly.
- No category QUALITY VERIFIED. Animation remains DEFERRED.

## No-cost NLE / QA / category acceptance (26 November 2026) — A40 Out, $0 spend

- Timeline settings persisted (`presenterSettings.timelineSettings`): mute, track volumes, overlay window/position, default transition.
- FFmpeg mix/overlay/captions honor mute + overlay window (render reflects mixer).
- Local draft recovery (`draft-recovery.ts`) + server autosave unchanged; save clears local draft.
- Export probe (`export-probe.ts`) + scorecard API can ffprobe workspace export assets; automated ≠ Quality Verified; fixtures rejected.
- Eight-category acceptance workflow (`category-acceptance.ts`) — planner+routing scaffolds; live caps listed as missing.
- Provider contracts: ASR/TTS/presenter schema validation, timeout/cancel/retry, fixture vs production classification.
- Tests: `video-nocost-professional-completion.test.ts` + stage3-5 → **12 pass / 0 fail** (ffprobe sample used for technical gates only).
- No GPU create; A40 stock still Out; no category QUALITY VERIFIED.

## Stages 3–5 approval + NLE/QA scaffolding (26 November 2026)

- **User approved** Stages 3–5 (Wan/ASR/TTS/presenter) and NLE/QA under lifetime ≤$25.
- Live RunPod read: prepaid **$9.3091022138**; pods=[]; **A40 Secure stock Out** @ **$0.59/hr** (CUDA 12.8/13.0/13.2) — **no Pod created** ($0 this increment).
- Product work shipped: quality scorecards API + evaluator; NLE ripple/trim/reorder/mute; fixture ASR/TTS/diarization/presenter adapters (approval-gated); presenter consent assert; status `stageApprovals`.
- Tests: `video-stage3-5-nle-qa.test.ts` + editing → **18 pass / 0 fail**.
- Honest: in-app Wan E2E and category QUALITY VERIFIED still **not** live — blocked on A40 stock + worker host. Fixture adapters ≠ production Whisper/Azure/MuseTalk.

## Stage 2 + consistency scaffolding (26 November 2026) — $0 spend

- Persisted on projects (no Prisma migration): `presenterSettings.productionCategoryId`, `referencePacks`, `categoryPanelSettings`.
- Modules: `reference-packs.ts`, `job-capability-routing.ts`, `consistency.ts`; wired into `service.ts`, `generation-jobs.ts`, planner, `/production-plan`, `/prompt-enhance`.
- UI: eight-category selection + deferred badge, restore on load, category panels, reference pack CRUD.
- Routing: deferred animation generative jobs rejected; podcast T2V rejected; custom cannot claim browser automation; likeness consent helper for avatar/lip-sync domains.
- Consistency: textual subject/product/brand locks in prompts + job submission; honesty that face-lock/IP-Adapter are not available.
- Status API honesty: `animationDeferred`, `activeProductionCategoryCount: 8`.
- Tests: stage2 + consistency + planner/media-kit → pass / 0 fail.
- Stages 3–5 (live Wan/ASR/TTS/avatar) **not started** — need approval/spend. Lifetime spend still ≈ **$0.68** of $25.

## Eight-category professional completion roadmap (26 November 2026) — $0 spend

- Animation marked **DEFERRED** in `production-categories` / `category-workflows` / UI label; code preserved.
- Audit package: `VIDEO_EIGHT_CATEGORY_PROFESSIONAL_COMPLETION_ROADMAP.md`, `FEATURE_GAP_REGISTER`, `ACCEPTANCE_MATRIX`, editor/AI/QA/readiness plans.
- Verdict: no category QUALITY VERIFIED; in-app generative E2E and true NLE still open; recommended first build = Stage 1 integration (no GPU).
- Tests updated for active=8 / deferred animation.

## Professional quality / model / cost investigation (26 November 2026) — $0 spend

- Research-only: nine-category stacks, model/license matrix, quality gates, A/B/C costs.
- Doc: `docs/VIDEO_PROFESSIONAL_QUALITY_COST_INVESTIGATION.md` + canvas `video-pro-quality-cost-investigation`.
- Verdict: pro quality across all nine **not** feasible on remaining $25; hybrid owned Wan + hosted premium + ASR/TTS/lip-sync required; animation needs dedicated path.
- No GPU/API purchases.

## Nine-category Video Production Engine — Stage 1 (26 November 2026) — no GPU spend

- Plan: `docs/VIDEO_NINE_CATEGORY_IMPLEMENTATION_PLAN.md` (gap analysis, mode map, capability matrix, architecture, DB/API/UI, stages, $25 GPU plan, acceptance).
- Shared engine: `features/video-studio/production-engine.ts` + per-category specs `category-workflows.ts`.
- Wired into planner catalog + `capability-registry` / `/video-ai/status` surface.
- Custom validation rejects browser-automation / fake animation / “researched fact” claims.
- Tests: `tests/video-production-engine.test.ts` + planner → **12 pass / 0 fail**.
- All nine categories remain **in_development** (none Verified Working / Quality Verified).
- Lifetime spend still ≈ **$0.68** of $25; Stage 1 used **$0** GPU.

## Careful A40 Wan T2V+I2V session (26 November 2026)

- Pod `72hxu8p6mvsfv6` A40 Secure EU-SE-1 @ $0.59/hr; terminated; pods=0 volumes=0.
- Session spend ≈ **$0.33**; lifetime ≈ **$0.68**; balance ≈ **$9.32**.
- Evidence: `wan-a40-care-SUCCESS.json`, care T2V (bit-identical to pilot) + real-photo I2V.
- Does **not** verify nine categories or professional quality.

## Full Video Module completion authorization pass (26 November 2026)

- Lifetime ≤$25 honored; prepaid **$9.65785**; **no Pod created** (supervised A40 window still required to avoid orphan billing).
- Spend guard: `infra/gpu/a40-validation-preflight.ts` + `tests/a40-validation-preflight.test.ts`.
- Ledger / funding / status: `docs/VIDEO_SPEND_LEDGER.md`, `VIDEO_MODULE_FUNDING_REQUIREMENT.md`, `VIDEO_MODULE_COMPLETION_STATUS.md`.
- No-cost product work: scene regen UX, duration clamp, script→narration, style-reference role, engine registry UI, export pixel QA, prompt source badges.
- Tests: media-kit + planner + scene-workflow + a40-preflight → **28 pass** in combined run.
- **Honest:** full generative module (ASR/TTS/avatar/animation/pro quality all categories) **not** complete within prepaid/$25.

## $25 A40 validation programme — read-only inspection (26 November 2026)

- Live MCP: balance **$9.657850213**; pods=[]; volumes=[]; endpoints=[]; prior billed **$0.34215**.
- A40 Secure **$0.59/hr**, stock **LOW** on CUDA **13.2** (CA-MTL-1 / EU-SE-1); Community A40 not usable.
- Weights **not** on RunPod (must re-download). Pilot Pod fully released.
- Costed plan written: `docs/VIDEO_A40_VALIDATION_25USD_PLAN.md`. **No provision in this pass.**
- Reduced plan expected new spend ≈ $1.50–$5 (worst ≤~$7); lifetime ≪ $25. Full $15+$4 needs balance top-up.

## Video blocker resolution sprint (26 November 2026) — no GPU spend

- Blocker register: `docs/VIDEO_BLOCKER_REGISTER.md` (code-inspected; not doc-only).
- Media kit UX: sort, upload-into-kit, remove-from-kit, image thumbs, ownership reject on save.
- Prompt enhance honesty: structured templates labeled **not AI-generated**; optional local Ollama only when configured; never paid cloud text.
- Planner scenes: generation status, lighting, character refs; persist on VideoScene; fit-durations helper.
- Quality: native / intermediate / upscale / final-export layers; renderer uses `validateExportDimensions`.
- Tests: media-kit + planner **19 pass / 0 fail** (fixtures labeled; not AI proof).
- Still gated: live Wan, vision, ASR/TTS/avatar/lip-sync/dubbing, native AI 4K, pro quality, browser E2E.

## Media Library → Prompt → Plan milestone (26 November 2026) — no GPU spend

- Reuses existing workspace `/assets` library (search/category/tag query params added).
- Production media kit (roles, scene assignment, prompt versions, quality preference) persisted in `presenterSettings.productionKit`.
- Save path rejects **any** referenced library ID (including kit-only assets) that is not a current workspace asset — tenant ownership gate.
- Honest media understanding API (`media-analyze`) — metadata/manual only; `automatedVisionAvailable: false`.
- Prompt enhancement API (`prompt-enhance`) — deterministic drafts, no paid LLM/generation; negative prompts omitted when unsupported.
- Planner consumes selected media + understanding + enhanced prompt; scenes carry `sourceAssetIds`, prompts, camera, engine.
- Quality recommendations disclose native Wan reference (704×1280) vs export/upscale (no false native 4K).
- Video Studio UI panel: library multi-select, preview, roles, manual descriptions, scene assign, analyze, improve prompt (side-by-side + version restore), plan, quality disclosure, apply.
- Journey wired: Media Library → Select → Describe → Analyze → Improve Prompt → Plan → Edit storyboard / scene assets → Quality → Review (Generate remains approval-gated).
- Tests executed (no GPU): `tests/video-media-kit.test.ts` + `tests/video-production-planner.test.ts` → **17 pass / 0 fail** (fixtures/mocks only; labeled). Browser UI E2E not run in this environment (no live `next` host).
- **Not verified / blocked:** automated vision, paid LLM enhance, live in-app Wan generation, professional quality, ffprobe-backed export dimension verification on real MP4s.

## Video-only directive (26 November 2026) — no new GPU spend

- Scope freeze: non-video studios **on hold** (`docs/VIDEO_ONLY_PHASE.md`); code preserved.
- **A40** remains the reference pilot; **L40 is not a required milestone**.
- Category-specific storyboard templates for all 9 production types.
- Capability matrix + gap inventory published.
- No-cost owned-worker integration tests (mock HTTP): auth, owner, cancel, download.
- Planner fixtures assert brief/script/storyboard/scene-second totals per category.

## Permanent Video Studio master directive workstream (26 November 2026) — no new GPU spend

### Part 1 — Independent pilot verification
- Re-hashed `wan-a40-t2v.mp4` / `wan-a40-i2v.mp4`; match AUDIT + SUCCESS.
- Live MCP: pods=[], volumes=[], balance **$9.657850213**; spend ≈ **$0.34**.
- Record: `.local-media/video-acceptance/wan-a40-pilot-INDEPENDENT-VERIFY.json`.
- Documented as **A40 pilot** (L40 stock NONE; chat-authorized fallback).

### Part 2–3 — Production categories + planner
- Nine categories in `features/video-studio/production-categories.ts`.
- Deterministic planner `production-planner.ts` + `POST .../video-projects/production-plan`.
- Video Studio UI: production-type grid, natural-language plan, apply-to-editor.
- Tests: `tests/video-production-planner.test.ts`.

### Part 6 / 8 / 10 / 13
- Multi-engine registry: `features/ai-video/capability-registry.ts` (exposed on `/video-ai/status`).
- Category quality scorecards expanded in `docs/VIDEO_AI_QUALITY_ACCEPTANCE.md`.
- i18n matrix: `docs/VIDEO_I18N_MATRIX.md`.
- Hosting plan (no provision): `docs/VIDEO_GPU_HOSTING_PLAN.md`.

### Part 9 — Integration verification + hardening
- Independent code audit: adapter/registry/worker/process path **PASS**; live E2E still open.
- Fixed duplicate usage reservation on idempotent create.
- Fixed poll-timeout importing output without SUCCEEDED.
- Progress remains heuristic until worker reports richer metrics — not fake media.

## Phase 1–3 follow-up (26 November 2026) — no new GPU spend

### Phase 1 audit
- Wrote `.local-media/video-acceptance/wan-a40-pilot-AUDIT.json`.
- Hashes match SUCCESS json; Pods=0; volumes=0; balance ≈ **$9.66** (spend ≈ **$0.34** under $8).
- **A40 was chat-authorized after L40 stock NONE** — not an automatic L40 SKU swap.
- Genuine Wan execution: **yes**. Professional quality: **no**. In-app integration: **partial (adapter wired, no live worker host)**.

### Phase 2 quality
- Spec: `docs/VIDEO_AI_QUALITY_ACCEPTANCE.md`.
- Circle clip = I2V on **PIL placeholder** + mismatched prompt.
- Rainy street = T2V; short (~2s) because `--frame_num 49` (default config is 121 ≈ 5s).
- Mode-completion **F** returned to `implemented_unverified` (execution ≠ pro quality).

### Phase 3 integration (code only; no rental)
- Adapter `features/ai-video/adapters/owned-wan-worker.ts` (owner-aware get/cancel/read; I2V staging upload).
- Worker routes: `POST /v1/assets/upload`, `GET /v1/jobs/{id}/output` (auth + owner isolation).
- Registry prefers `VIDEO_AI_PROVIDER=owned` / configured `OWNED_INFERENCE_WORKER_*`.
- Generation processor: `ownerId`, duration cap, cancel→provider.cancel, local path resolve for owned I2V, asset import + usage settle.
- Phase 5 checklist: `docs/VIDEO_STUDIO_IN_APP_ACCEPTANCE.md`.
- Live end-to-end still needs a running worker host + explicit approval — **not started**. No new GPU spend.

## Secure A40 Wan pilot SUCCESS (26 November 2026) — ≈$0.34 / $8

### Authorization
≤$8 Wan T2V+I2V. L40 Secure was `NONE`; user authorized **A40** fallback. Prepaid balance started at **$10.00**.

### Execution
| Item | Result |
| --- | --- |
| Pod | `n9sw7hb8prrds8` Secure A40 CA-MTL-1 @ **$0.59/hr** |
| Image | `runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404` |
| Model | `Wan-AI/Wan2.2-TI2V-5B` @ `921dbaf3…` |
| T2V | **SUCCESS** `wan-a40-t2v.mp4` H.264 704×1280, 49 frames, ~2.04s |
| I2V | **SUCCESS** `wan-a40-i2v.mp4` from still, same probe shape |
| Attention | SDPA fallback (flash-attn skipped to protect budget) |
| Ending balance | **$9.66** → spend ≈ **$0.34** |
| Cleanup | Pod **terminated**; pods=0; network volumes=0 |

### Evidence
- `.local-media/video-acceptance/wan-a40-t2v.mp4`
- `.local-media/video-acceptance/wan-a40-i2v.mp4`
- `.local-media/video-acceptance/wan-a40-i2v-source.png`
- `.local-media/video-acceptance/wan-a40-pilot-SUCCESS.json`

### Product status
Mode-completion **E/F** for T2V and I2V marked **verified_working** with pilot evidence. In-app owned-worker job wiring remains open.

## L40 ≤$8 pilot attempt (25 November 2026, ~17:39 IST) — STOPPED, $0

### Authorization
Chat-authorized **one** Secure Cloud L40 Wan 2.2 TI2V-5B pilot (T2V + I2V) with **$8 cumulative hard cap** remains valid. Approval was **not** re-requested.

### Result
| Item | Status |
| --- | --- |
| Credentials (`secure-env.ts`) | **FAIL** — `RUNPOD_API_KEY` absent from process env and `.env.local` (`.env.local` exists with DB/auth/FFmpeg keys only) |
| `npm run gpu:l40-preflight` | **FAIL** — `MISSING_RUNPOD_API_KEY`, `LIVE_PREFLIGHT_UNAVAILABLE` |
| Projected cost (reference) | **$4.29** ≤ $8 (forecast preserved; live auth/credit/L40 stock not queried) |
| Deployment started | **No** |
| T2V AI MP4 | **Not run** |
| I2V AI MP4 | **Not run** |
| Exact spend | **$0.00** |
| Paid resources created / remaining | **None** |
| Cleanup | **N/A** — nothing rented |

### Evidence
- `.local-media/video-acceptance/l40-pilot-ABORT.json` (prior abort preserved)
- `.local-media/video-acceptance/l40-pilot-cost-forecast.json`
- `.local-media/video-acceptance/l40-pilot-preflight.json`
- `.local-media/video-acceptance/l40-pilot-resume.json`
- `.local-media/video-acceptance/l40-pilot-resume-state.json`
- `.local-media/video-acceptance/l40-pilot-ATTEMPT-2026-11-25-1739.json`

### Product gate
AI **T2V** and **I2V** remain **blocked** until credentials + preflight PASS + genuine Wan inference + validated MP4s.

### Prerequisite to continue (same pilot / scope / budget)
1. Set `RUNPOD_API_KEY` in process environment or uncommitted `.env.local` (never commit).
2. `npm run gpu:l40-preflight` must PASS (auth, usable credit ≥ projected, Secure L40 available, ≤$8).
3. Then `L40_PILOT_EXECUTE=true npm run gpu:l40-resume` and follow `L40_OPERATIONS.md` (auto Pod create still refused by adapter until operator runbook).

## Video Studio remaining local completion (25 November 2026) — no spend

### Completed
- Nine-mode consistency tests (`tests/video-mode-consistency.test.ts`) tying `VIDEO_CREATION_MODES` ↔ matrix ↔ UI ↔ docs.
- Debounced autosave for saved projects; status pill; skip-link + focus-visible + mobile CSS.
- Actionable QA findings (`action` field) in Export preflight.
- Transcript assistance UI labeled **not ASR / not automatic AI discovery**; helpers moved to browser-safe `transcript-highlights.ts` (fixed Turbopack `node:child_process` client panic).
- AI capability candidate matrix: `docs/VIDEO_AI_CAPABILITY_CANDIDATES.md`.
- L40 ops prep (no execution): `infra/gpu/wan22-ti2v-a5000/scripts/L40_OPERATIONS.md`.
- Browser evidence: `.local-media/video-acceptance/browser-evidence/vs-shell-desktop.png`, `vs-shell-mobile-390.png` (9 mode cards confirmed in DOM).
- Static a11y audit script: `scripts/video-studio-a11y-audit.mjs` PASS.

### Tests executed (exact)
| Suite | Result |
| --- | --- |
| mode-consistency + mode-completion + project-quality + gpu-infra | **16 pass** |
| video-editing-generation | **16 pass** (earlier) |
| Wan worker pytest | **13 pass** |
| video-worker-export | **1 pass** |
| eslint (changed VS files) | **PASS** after autosave/lint fix |
| tsc | Pre-existing `ProcessEnv` errors in `tests/video-studio.test.ts` only; no new component errors |
| tenant-isolation | **FAIL** — `permission denied for table video_render_jobs` (DB role env; not a UI regression) |
| Browser E2E | Shell loaded signed-in; 9 modes in DOM; mobile stack verified. Full save/render click path not fully automated this pass |
| Static a11y | **PASS** |

### Blocked (unchanged)
Generative T2V/I2V remain blocked on `RUNPOD_API_KEY` + genuine Wan L40 validation (≤$8 pilot authorized; $0 spent). V2V, neural enhance, ASR discovery, TTS, dubbing, avatars, lip-sync — still approval/weights. L40 not rented.

## Video Studio Phase J local QA + heuristic reels (25 November 2026) — no spend

### Implemented
- `features/video-studio/project-quality-check.ts` — pure preflight report (errors/warnings/info) for conventional export readiness.
- Export panel shows live QA findings; blocking errors feed `renderBlockedReason`.
- Pasted-transcript cue parser + heuristic scoring in long-video UI (never labeled as ASR).
- Unit tests: `tests/video-project-quality.test.ts` (2 passing).

### Not claimed
- No ASR, no embedding AI, no generative MP4, no lip-sync QA scores.

## Video Studio Phases A–B (25 November 2026) — no spend

### Implemented

- Premium Video Studio shell (`vs-root` / `vs-shell`) with Figtree + teal/amber creative chrome — not a generic admin dashboard.
- Layout: left tool navigation, central preview + mode-aware workspace, multi-track timeline (zoom / ruler / playhead), right inspector (media, storyboard drag-reorder, projects, versions), top toolbar (New / Undo / Redo / Save / Generate AI / Export MP4).
- Design tokens and responsive stacking in `app/video-studio.css`; component wiring in `components/dashboard/video-studio.tsx`.
- Feature/acceptance map: `docs/VIDEO_STUDIO_FEATURE_SPEC.md`.
- Mode completion matrix updated to recommend **L40** (A5000 blocked) for T2V/I2V generative gates.

### Tested

- TypeScript parse of `video-studio.tsx` after shell rebuild (prior JSX parent/brace errors fixed).
- Existing project `tsc` still reports unrelated pre-existing errors outside this module; no new `video-studio.tsx` syntax failures after the fix.

### Outputs generated

- UI/CSS/docs only. **No** generative MP4. Conventional acceptance MP4s unchanged.

### Incomplete / next

- Phase C: export/render job panel restored inside the new shell (retry/cancel/download). FFmpeg worker path unchanged.
- Phases D–H remain **blocked** pending L40 + weights approval (not requested).
- Browser E2E / a11y of the new shell not yet run.
- Mode-completion matrix + unit test updated for L40 / `blocked_approval` (A5000 no longer implied as pilot host).

### External dependency

- None activated. Proposed RunPod Secure L40 remains unauthorized.

## GPU re-selection after A5000 RAM block (25 November 2026) — no spend

**Recommended first GPU: RunPod Secure Cloud L40 (48 GB VRAM / 94 GB RAM @ $0.82/hr).**  
**Spending approval: not requested.** Evidence: `infra/gpu/wan22-ti2v-a5000/GPU_SKU_COMPARISON.md`.

| Candidate | Secure $/hr | VRAM / RAM | Pilot fit | Verdict |
| --- | --- | --- | --- | --- |
| **L40** | **0.82** | **48 / 94** | ~$7.2 for 8 h + 3 d vol | **Recommended** |
| A40 | 0.59 | 48 / 50 | ~$5.3 | Marginal RAM; secondary only |
| RTX A6000 | 0.69 | 48 / 50 | ~$6.1 | Same RAM as A40, worse price |
| RTX 4090 | 0.89 | 24 / 41 | ~$7.7 | Fail practical RAM + VRAM edge |
| Vast.ai GB200 | ~8.13–9.42 | ~185 / ~239 | ≤1 h in $8 | Reject (cost + ARM stack) |
| A5000 | 0.27 | 24 / 25 | — | **BLOCKED** |

Why L40: clears ≥48 GB host-RAM floor with margin, 48 GB VRAM clears ~24 GB measured peak, CUDA 12.1 matches our Dockerfile, and the **$8** pilot still covers ~9–10 GPU hours.

No-spend Docker validation: `Dockerfile.ci` + `.github/workflows/wan22-worker-ci.yml` + `DOCKER_CI_VALIDATION.md` (Wan **code** only; no weights; no Pod). Local Docker CLI still absent on the laptop.

## Wan 2.2 readiness remediation (25 November 2026) — no spend

FAIL items **3 / 6 / 7 fixed locally**. A5000 item **2 BLOCKED**; **L40 selected on paper** as replacement. **No spending approval requested.**

| # | Item | Verdict |
| --- | --- | --- |
| 1 | Checkpoint / license | **PASS** |
| 2 | First-pilot host (L40) | **PASS on paper** — A5000 still BLOCKED |
| 3 | Docker / deps | **PASS** (pins + CI Dockerfile) |
| 4–5 | Size / costs | **PASS** |
| 6–7 | Security / generate.py wiring | **PASS** (not executed) |
| 8–9 | Acceptance defined / nothing activated | **PASS** |

### Still not done

- No Pod, weights, or AI MP4
- Full CUDA image not built on this laptop
- **$8 / $25** remain proposals only — **not authorized**

## Cloud GPU / owned Wan inference architecture (25 November 2026)

### Decision recorded

- Customers: browser-only; no local GPU/Python/models.
- Dev GPU direction: **RunPod Secure Cloud**; **L40** is the recommended first Wan TI2V host after A5000 host-RAM block (`GPU_SKU_COMPARISON.md`). A5000 remains blocked. Proposed max **$25** / pilot **$8** remain proposals only (not permission).
- Secondary if L40 unavailable: **A40** (50 GB RAM — thin margin), separate acceptance of risk.
- Production planned: **GCP**, portable worker.
- First model: **Wan 2.2 TI2V-5B** for owned T2V/I2V — not hosted Wan APIs / not RunPod public gen endpoints.

### Implemented locally (no spend)

| Artifact | Purpose |
| --- | --- |
| `infra/gpu/types.ts` + RunPod/GCP adapters | Portable infra; createInstance refuses without approval / blocks auto-provision |
| `infra/gpu/owned-inference-worker.ts` | HTTP client to our worker URL |
| `infra/gpu/wan22-ti2v-a5000/` | Worker + Dockerfile(+`.ci`), `GPU_SKU_COMPARISON.md`, cost estimate, checklists |
| `docs/CLOUD_GPU_INFERENCE_ARCHITECTURE.md` | Architecture record |
| `/video-ai/status` | Exposes `gpuInfrastructure`, `ownedInferenceWorker`, customerExperience |
| `tests/gpu-infra.test.ts` | Refuse-without-spend + package presence |

### Explicitly not done

- No RunPod account activation, pod rental, weight download, or paid API calls.
- No successful Wan AI inference MP4.
- Conventional Video Studio fallbacks remain available and separately evidenced.

## Close limitations / A–G tracking + enhancement (25 November 2026)

Limitations are tracked as **open product requirements**, not final scope cuts.

### Implemented now

- `mode-completion.ts` — A–G matrix for all eight modes; none `fullyComplete`.
- `model-catalog.ts` — license / VRAM / RAM / resolution / duration / I/O / tested-quality / deployment for Wan, CogVideoX, LTX (caution), fal/Runway optional, Real-ESRGAN-class, RIFE-class.
- T2V + V2V AI prompt compose/parse; Wan21 **inference plan** writer (no weights, no generate.py).
- Conventional enhancement pipeline + API/UI; inspected MP4 evidence.
- Stronger highlight heuristics (still not embedding AI); status API exposes matrix + catalog + open gaps.
- Video Studio shows open generative limitations in the mode panel.

### Evidence

| Check | Result |
| --- | --- |
| `tests/video-mode-completion.test.ts` | matrix, catalog, compose, Wan plan, enhancement MP4 |
| Enhancement MP4 | `.local-media/video-acceptance/video-enhancement-conventional-latest.mp4` |
| AI inference | **Not executed** (hardware/approval) |

### Explicit open requirements (not closed)

Genuine AI T2V / I2V / V2V transform / neural enhance / ASR auto-highlights / slide AI narration / sequence AI motion.

## Image-to-Video creation workflow (25 November 2026)

### Implemented

- `features/video-studio/image-to-video.ts` — conventional still storyboard builder; prompt/negative/motion/camera/subject/consistency compose+parse; AI model candidate registry (Wan, CogVideoX, fal, Runway) with license/VRAM/limits — **no downloads**.
- API `GET/POST .../video-projects/image-to-video-prepare`.
- Video Studio UX for I2V; also Video-to-Video / Enhancement and Clip-to-Video prepare panels (`video-to-video.ts`, `clip-to-video.ts`).
- fal/Runway adapters + generation worker parse I2V option headers and pass negative/motion/camera when approved (still gated).

### Evidence

| Check | Result |
| --- | --- |
| `tests/image-to-video.test.ts` | 5 passed |
| Adapter suite | still passing with I2V parse hooks |
| MP4 | `.local-media/video-acceptance/image-to-video-latest.mp4` — H.264 720×1280, ~6s |
| Probe JSON | `image-to-video-latest.json` records `aiMotionExecuted: false` |

### Honest status

- Delivered path = **conventional still-image assembly**.
- **AI motion was not executed** (no CUDA host / no weight download / no paid API).
- Ken Burns is not used and must not be labeled AI.

## Text-to-Video creation workflow (25 November 2026) — actual product work

Priority shifted from architecture docs to **working Video Studio creation**.

### Implemented

- `features/video-studio/text-to-video.ts` — plan from brief/script, Sharp PNG text-cards, workspace asset save via `prepareTextToVideoStoryboard`.
- API `POST .../video-projects/text-to-video-prepare`.
- Video Studio UI: selectable mode cards, Text-to-Video preparation panel, Image Sequence builder (`buildImageSequenceScenes`).
- Modes copy updated so conventional paths describe real create/export steps; generative AI stays optional/honest.

### Tested output evidence

| Check | Result |
| --- | --- |
| `tests/text-to-video.test.ts` | 4 passed (plan, image-sequence builder, PNG signature, FFmpeg MP4) |
| MP4 | `.local-media/video-acceptance/text-to-video-latest.mp4` — H.264 720×1280, ~12s, ~184 KB |
| Probe JSON | `.local-media/video-acceptance/text-to-video-latest.json` |

### Honest claims

- This Text-to-Video path is **conventional text-card / storyboard assembly**, not generative AI motion.
- Generative adapters remain coded + gated; no paid APIs, weights, or GPUs activated.

### Remaining Video mode work

Continue builders/UX for Image-to-Video, Video-to-Video, Clip-to-Video, Enhancement (conventional reframe paths already partially verified), then polish Presentation/Reels. Owned generative inference still approval-blocked.

## Permanent product directive audit & incorporation (25 November 2026)

### Directive

Published [PERMANENT_PRODUCT_DIRECTIVE.md](./PERMANENT_PRODUCT_DIRECTIVE.md) and [docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md](./docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md). Updated [PRODUCT_VISION.md](./PRODUCT_VISION.md), [REQUIREMENT_CHECKLIST.md](./REQUIREMENT_CHECKLIST.md), [ROADMAP.md](./ROADMAP.md), and cross-linked [docs/ADVANCED_VIDEO_AI_RESEARCH.md](./docs/ADVANCED_VIDEO_AI_RESEARCH.md). No working code discarded; no weights/APIs/GCP activated.

### Audit — what already aligns

| Area | Evidence |
| --- | --- |
| Replaceable video AI adapters | `features/ai-video/provider-registry.ts` + fal/Runway/Wan21; gated by `VIDEO_AI_PROVIDER_APPROVED` |
| Durable generation jobs | `video_generation_jobs` + `npm run video:ai-worker`; unit tests refuse live calls without approval |
| Conventional ≠ AI | Checklist/modes separate FFmpeg assembly from generative AI; walkthrough MP4s are conventional |
| Speech/ASR/presenter adapters | Coded with approval gates; no live synthesis/transcription verified |
| Shared assets / tenancy | Workspace assets, RLS, video versions — preserved |
| Video research toward ownership | `docs/ADVANCED_VIDEO_AI_RESEARCH.md` (UVE phases 0–6) |

### Audit — gaps vs permanent ownership (honest)

| Gap | Status | Bucket |
| --- | --- | --- |
| Platform-wide model/capability registry | In development (video only today) | Local now |
| Owned generative video backbone | Not started | Hardware + weight approval |
| Owned image generative backbone | Blocked (ComfyUI adapter exists; no model) | Hardware + weight approval |
| Proprietary fine-tunes / training | Not started | Training + approval |
| Cross-domain eval harness | Not started | Local now (scaffold) |
| GCP production infra | Not started (deferred until Video Studio complete) | Future GCP + approval |
| Live AI video/TTS/ASR/presenter outputs | Unverified | Approval (optional paid) and/or hardware+weights (owned) |

### Active priority unchanged

Continue Video Studio: conventional completeness + UVE Phase 1 orchestration/benchmarks without spend. Optional paid adapters and weight downloads remain genuine approval items only.

## Advanced Video AI research & independent strategy (25 November 2026)

Deliverable: `docs/ADVANCED_VIDEO_AI_RESEARCH.md`.

- Benchmarked publicly documented capabilities of Google Veo 3/3.1, OpenAI Sora 2 (historical; Videos API shut down 24 Sep 2026), Runway Gen-4.x/Aleph, Kling 3/4, and Adobe Firefly as a multi-model hub — **references only**, not required providers.
- Distinguished confirmed doc/tech-report facts from marketing claims.
- Recommended independent stack: own **Universal Video Engine** orchestration; preferred open backbone **Wan 2.x (Apache-2.0)** with CogVideoX-2B for entry research; LTX/Hunyuan/CogVideoX-5B need extra license caution.
- Defined quality benchmarks, hardware tiers, training/fine-tune stages, and Phases 0–6 from current Video Studio to owned generative AI.
- **No** model downloads, GPU provisioning, or paid API activation. Checklist/roadmap updated with research complete and owned-backbone phases Not started.

## Video Studio mandatory AI adapters milestone (25 November 2026)

### Goal

Stop treating the eight core AI capabilities as documentation-only. Implement **real replaceable adapters + async jobs** without purchasing credits or downloading weights.

### Implemented

| Capability | Adapter(s) | Job/worker | Verified live output? |
| --- | --- | --- | --- |
| Text/Image/Video-to-Video + enhancement | `fal` (Wan 3.0 / Kling), `runway` (gen4.5 / gen4_turbo), `wan21` CLI | `video_generation_jobs` + `npm run video:ai-worker` | **No** (approval required) |
| Indian TTS | Azure Neural, Indic Parler home, Piper | status via `/video-ai/status` | **No** |
| ASR | OpenAI Whisper API, Whisper CLI, IndicWhisper | status + highlight pipeline | **No** |
| Presenters | Runway `avatar_videos`, MuseTalk | status | **No** |
| Auto highlights | ASR cues → `scoreHighlightsFromTranscript` → reel packager | unit-tested scoring | **No live ASR** |

### Explicit approvals needed from you

Documented in `docs/VIDEO_AI_ENGINES.md`: **(A) fal.ai key + spend**, **(B) Runway Dev credits** (also avatars), **(C) Indic Parler-TTS ~3.8 GB weights**, **(D) Whisper/IndicWhisper weights**. Recommended first: fal Wan 3.0 for video AI.

### Tests

`tests/video-ai-adapters.test.ts` — approval refusal (zero network), approved Runway/fal request shaping, honest speech/ASR/presenter status, highlight scoring.

## Video Studio follow-up from gap inventory (25 November 2026)

Acting on [Explore Video Studio gaps](1301a0b8-287b-403c-8d4f-b96ba93244ef) safe next steps (no weights/paid APIs/GCP):

- **PPTX hardening:** `inspectPptxSlideImport` returns imported stills plus skipped text-only/vector slides with explicit reasons; UI surfaces skip summary.
- **Product-image marketing:** `buildProductImageMarketingScenes` builds conventional still storyboards (name/value/CTA/captions); UI builder wired.
- **Delivery presets:** IG/TikTok/YouTube/LinkedIn/4:5 targets apply aspect/resolution/duration only (not publishing).
- **Honesty surfacing:** `video-provider/status` now returns local FFmpeg status plus AI generation, speech probe, transcription probe, research status, and delivery presets.

Evidence: unit tests for product scenes, delivery presets, and mixed PPTX skip reporting in `tests/video-editing-generation.test.ts`. Genuine AI remains blocked.

## Video Studio commercial + provider-independent milestone (25 November 2026)

### Priority

Exclusive Video Module work continues; GCP Terraform/Cloud Run/Cloud SQL/Cloud Tasks deferred until Video Studio A–G are complete or honestly blocked.

### What landed

- **AI generation jobs (not AI media):** `video_generation_jobs` table + RLS, create/list/cancel/retry APIs, UI request panel. Jobs stay `WAITING_FOR_PROVIDER` without inventing outputs. Usage reservation recorded per request.
- **Provider registry:** `discoverVideoGenerationProvider` / `resolveConfiguredVideoGenerationStatus` for Runway (key + base URL) and Wan2.1 (`WAN21_HOME` + `generate.py`) only when `VIDEO_AI_PROVIDER_APPROVED=true`. Submit/getJob/cancel/readOutput still throw until an approved worker run is enabled. No paid API calls; no weight downloads.
- **Speech/ASR probes:** PATH/env detection for Piper, eSpeak NG, Whisper CLI, Indic homes — capability messages only; no synthesis/transcription execution.
- **Professional editing (conventional):** scene split/merge, undo/redo, multi-track timeline read-model, workspace brand-kit apply, SRT/WebVTT caption export API + UI links.
- **Usage ledger:** `video_usage_events` with reserve/settle/refund/list; render jobs attempt reservation after queue (never blocks render on ledger failure). Worker settles reserved units on FFmpeg success and refunds/cancels on terminal failure/cancel; generation cancel adjusts reserved units.

### Evidence

| Item | Status | Proof |
| --- | --- | --- |
| Split/merge/timeline/brand kit/caption export/usage math/provider gate | Verified working (unit) | `tests/video-editing-generation.test.ts` + existing `video-studio` suite — 28 passed together |
| Migration `202611250003_video_generation_and_usage` | Applied on local embedded Postgres | `prisma migrate deploy` with admin URL |
| Genuine AI video/TTS/ASR output | Blocked | Hardware + approval; adapters refuse live work |

### Commands

- `node --import tsx --test tests/video-editing-generation.test.ts tests/video-studio.test.ts` — pass
- Prisma client regenerated; schema includes `VideoGenerationJob` and `VideoUsageEvent`

### Honest next Video work

- Wire usage settle/refund to render/generation success and cancel paths
- Browser verify new UI (AI request, brand kit, captions, split/merge)
- PPTX and product-image conventional journeys still open
- Do not mark Text-to-Video AI complete without a real provider result

## Video Module remaining-gaps milestone (25 November 2026)

### What landed

- **Multi-reel packaging:** `reel_collection` JSON on `video_projects` plus `reel_id` on `video_render_jobs` (migration `202611250002`). Manual highlight ranges create editable reels (timing, aspect, resolution, narration/captions, branding, reorder/delete). Pack queue/progress/cancel APIs and UI; worker applies `projectSnapshotForReel` for per-reel conventional exports. Not AI discovery.
- **Research/fact-check:** `research_claims` migration applied locally; claims store source URL, verification status, sceneIndexes, and `origin` (`manual` | `provider`). Provider-origin claims are rejected unless `researchProviderStatus().configured` (currently always false). No invented citations.
- **Capability gating:** `resolveLocalRendererCapabilityLimits` advertises max duration (default 120s under 12 GiB RAM; override via `FFMPEG_VERIFIED_MAX_DURATION_SECONDS`) and advertises 4K only when both `FFMPEG_ENABLE_4K` and `FFMPEG_VERIFIED_4K` are true. Queueing respects advertised resolution/duration.
- **Provider comparison:** `docs/VIDEO_AI_PROVIDER_COMPARISON.md` covers Wan2.1, Runway/Kling cloud routes, Indic-TTS, IndicWhisper/IndicConformer, MuseTalk/avatars. No weights downloaded; no paid APIs activated.
- **Auth/RSC fix for browser:** `getAuth()` is a process singleton; onboarding/workspaces call `await connection()` before better-auth so Next.js 16 does not block on `Math.random()` during prerender.

### Migrations (local embedded Postgres)

- Applied without destroying data: `202611250001_video_research_claims`, `202611250002_video_reel_collection`.
- Verified columns: `video_projects.research_claims`, `video_projects.reel_collection`, `video_render_jobs.reel_id`.
- Bootstrap helper: `npm run db:local:embedded` (`scripts/bootstrap-local-postgres.mjs`).

### Evidence

| Requirement | Implemented | Test / output | Browser |
| --- | --- | --- | --- |
| Brief/script/scenes save | Yes | Unit + walkthrough API | UI open + brief fill in Cursor browser |
| Research claims + scene links | Yes | Unit (manual/provider gate) + walkthrough | UI section visible |
| Multi-reel pack + progress | Yes | Unit packaging + walkthrough queued 2 reel jobs | UI controls present |
| Upload image/clip/audio/music/logo | Yes | Walkthrough uploads + worker render | Upload control present; uploads via authenticated session script |
| Captions/timing | Yes | Unit + walkthrough MP4 | — |
| Queue export + worker progress | Yes | `test:video-worker` + walkthrough SUCCEEDED | Worker process observed |
| Preview/download MP4 | Yes | 294,822-byte file; ffprobe 720×1280 / 12.000s / H.264+AAC; browser opened `video/mp4` content URL | Yes (content URL) |
| Restore prior version | Yes | Walkthrough restored version 1 | — |
| Tenant/asset protection | Yes | Unauthenticated asset → 401; owner → 200 | — |
| HD/Full HD conventional | Yes | Unit actual-file tests | — |
| Progressive duration | Yes | HD 15/30/60s stills OK (`capability-probe-latest.json`) | — |
| 4K / 30 min | Partial / gated | 2s 4K still probe OK; 1800s not run; not advertised | — |
| AI video/TTS/ASR/avatar | No | Comparison doc only | — |

### Verification commands

- `npm run test:unit` — 45 passed (includes reel packaging, capability gates, progressive probes).
- `npm run test:video-worker` — passed (migrations include reel_id grant).
- Signed-in walkthrough: `node scripts/video-signed-in-walkthrough.mjs` against local Next + embedded Postgres + `video:worker`.

### Honest limits

- This laptop (~7.65 GiB RAM, Iris Xe, no CUDA) remains unsuitable for local Wan2.1/ComfyUI AI video.
- Raise `FFMPEG_VERIFIED_MAX_DURATION_SECONDS` / `FFMPEG_VERIFIED_4K` only after inspecting successful complex exports; short still probes are not routine production proof for 4K or 30-minute jobs.

## Customer workflow increment: creative direct manipulation and DOCX-to-brochure import (18 November 2026)

- Creative canvas layers can be selected and pointer-dragged; position/size/crop values remain persisted and the existing PNG renderer consumes the same settings. Browser interaction remains unverified due the known local browser/server access restriction.
- Brochure Studio can upload/select a workspace DOCX, bounded-validate and extract paragraph text, split it into at most 12 editable pages, save it, and retain the source DOCX through `sourceAssetIds` plus a `BROCHURE_SOURCE` asset-usage reference. Source files remain private. Cross-workspace import, deletion protection, and source-reference cleanup are PostgreSQL-tested. It is a content-preserving import, not AI rewriting.
- DOCX extraction has conservative limits (20 MB compressed source, 180 entries, 40 MB decompressed total, 8 MB per entry, ratio 80), with no filesystem extraction or document execution. PDF/PPTX text extraction, existing-brochure redesign, and visual review remain unsupported/outstanding.
- Evidence: actual DOCX export was re-imported and paragraph content inspected in unit tests; PNG/PDF/DOCX/PPTX artifact tests pass. `npm run test:unit`: 30 passed, 1 FFmpeg test skipped; PostgreSQL 18.6 tenant/lifecycle suite passed, including migration, DOCX-to-brochure persistence and source reference checks. Lint, TypeScript, and the isolated production build all passed for this revision. The isolated build output and generated tsconfig references were cleaned up; existing dev output was left alone.

## Customer workflow increment: creative source safety and brochure page editing (18 November 2026)

- Creative Studio now exposes Creative-to-Creative source selection from saved image outputs in the same workspace. Saving validates the source creative and image under the current tenant; deleting a source creative returns a conflict while a derived creative still refers to it. PostgreSQL tests cover persistence, cross-tenant denial, and the deletion guard.
- Brochure/Design Studio pages can be moved up/down and duplicated with their editable text and shared image references. The existing document save/export pipeline preserves array order. Unit tests cover bounds and independent image-reference arrays; PostgreSQL verifies persisted page sequence.
- Evidence: lint and TypeScript passed; unit suite passed (29 passed, 1 FFmpeg integration skipped because FFmpeg/ffprobe are not installed); PostgreSQL 18.6 tenant test passed; isolated production build passed. PNG/PDF/DOCX/PPTX generation remains covered by existing artifact tests. No configured image-generation provider, browser walkthrough, or FFmpeg runtime was available, so this increment does not claim real AI image output or MP4 rendering.
- The cumulative status and remaining studio/provider requirements are tracked in [REQUIREMENT_CHECKLIST.md](./REQUIREMENT_CHECKLIST.md). These workflow increments do not mark either studio complete.

## Google Cloud readiness increment: image generation leaves the web request (November 2026)

- Review confirmed that PostgreSQL/Prisma already use PostgreSQL-compatible transactions, RLS and bounded connection pools; video rendering already uses a separate worker. However, image generation was running inside an HTTP route, and all shared media storage still resolves local filesystem paths. Local environment variables are used for provider/database configuration, but Secret Manager integration, Cloud SQL connectivity, GCS, Cloud Tasks, Cloud Monitoring, credit reservations and provider usage settlement are not implemented.
- Moved image generation into a separately started local worker. The browser/API creates the persistent job and returns; a database queue adapter claims work with `FOR UPDATE SKIP LOCKED`. The compatibility `/run` route now only returns persisted status and cannot perform the long render itself. Run the worker explicitly with `npm run image:worker` and `IMAGE_GENERATION_WORKER_ENABLED=true`; the worker requires the app `DATABASE_URL` plus a restricted `IMAGE_GENERATION_WORKER_DATABASE_URL`.
- Added a worker role setup script and RLS policy. The queue role can see queue identifiers and the two counters needed for progress recovery, and can update only job state/lease columns. It does not have access to prompts, assets, source-file contents, output IDs, or studio content through that connection. The worker then uses tenant-scoped application transactions with the original job requester’s membership to read authorized source data and save outputs.
- Added a small `JobQueue<T>` claim contract with a PostgreSQL polling adapter. This establishes a boundary for local queue implementation, but a Cloud Tasks publisher/HTTP delivery adapter and outbox are not implemented. Job records remain the durable source of truth. Video and image workers are currently separate executables and currently use distinct queue adapters.
- Job leases expire and can be reclaimed after a worker process stops; progress and saved outputs remain persisted. Retries are bounded and can be requested by the user. There is no automatic credit reservation/settlement, per-workspace hard AI spending limit, or provider invoice reconciliation yet. These controls must exist before enabling a metered provider.
- Each ComfyUI variation now uses a deterministic seed derived from the persisted job ID and variation slot. A retry of a deterministic workflow can therefore reproduce a file after an interruption between saving its shared asset and linking it to the job; workspace SHA-256 deduplication then reuses the saved file. This relies on the configured workflow honoring the required seed placeholder and deterministic model execution; it is not a guarantee for a stochastic/seed-ignoring provider.
- **Cloud deployment gaps remain:** (1) shared assets, previews, rendering inputs/outputs, and reconciliation depend on `.local-media` and local paths; no provider-neutral object-storage implementation/GCS adapter exists; (2) Cloud Tasks dispatch and Cloud Run worker delivery are not implemented; (3) current ComfyUI provider only permits loopback URLs and cannot directly target a remote hosted model; speech/video AI are unavailable and text/image adapters are separate; (4) environment variable loading exists, but Google Secret Manager and Cloud SQL connector/IAM authentication are not connected; (5) operational logging is mostly console output and there are no Cloud Monitoring metrics, alerts, traces, or production health/readiness endpoints; (6) no workspace credit reservation ledger or transactional outbox exists; (7) tenant RLS is database-scoped and tested, while local file ownership still depends on server path guards and workspace metadata. Do not describe the product as Cloud-deployable until these prerequisites are implemented and verified.
- No Google Cloud project/resource/API was created, no credentials were configured, no production/customer data was uploaded, and no paid provider was called.
- Verification for this increment: `npx prisma generate` passed; `npm run lint` passed; `npx tsc --noEmit` passed; `npm run test:unit` passed (26 passed, 1 optional FFmpeg integration skipped); `npm run test:tenant` passed against temporary PostgreSQL 18.6 after applying all migrations (1 integration test passed); isolated-output `npm run build` passed with the new worker code and route included. PostgreSQL integration verified concurrent claims by two restricted worker connections, a claimed retry, and denial of prompt reads by the worker queue role. Unit tests verify deterministic variation seeds. A permission issue found on the first test run was fixed by granting only the two required numeric progress columns. The build output directory was removed and normal `.next` generated references restored. Existing `.next` development output was not modified.

## Real AI image generation readiness and job workflow (November 2026)

- Added persisted workspace-scoped image-generation jobs for Text-to-Image and provider workflows that accept a reference image. Jobs record the creative, source image ID, prompt, dimensions, variation count, completed output IDs, status, progress, safe error summary, bounded attempts, request idempotency key, and an expiring worker lease. RLS and composite workspace/creative foreign keys protect tenant boundaries.
- Creative Studio now queues a provider job, starts it through an authenticated same-origin API, polls progress, saves each returned PNG as a private workspace asset, links it to the creative, and offers retry/restart/status actions. Layout variations are explicitly named editable layouts and remain separate from provider-generated image outputs. The ComfyUI adapter accepts Text-to-Image workflows and Image-to-Image only when its workflow includes the `{{INPUT_IMAGE}}` slot.
- The worker renews its five-minute lease during active work. Its lease token is checked on progress, output and status writes, so an expired worker cannot overwrite a retry. A stale lease becomes a safe, retryable failed job; already saved outputs remain attached. This is a persisted job workflow, not a distributed durable worker: execution is currently initiated by a request and browser reload does not yet show a recent-jobs list.
- **Actual AI output status:** no model was available, so this machine has generated no AI image. The adapter test uses a locally created fixture PNG to verify provider protocol, output validation and dimensions; it is not an AI-generation test. No output is described as AI-generated unless returned by a configured real provider.
- **Verified hardware snapshot:** Windows 11, Intel Core i5-1135G7, 8 logical cores, 8,215,099,248 bytes total RAM (~7.65 GiB), and 840,491,008 bytes free (~0.78 GiB) at sampling time. Windows display enumeration identifies Intel Iris Xe integrated graphics with shared memory; an exact dedicated VRAM figure is not applicable/available. The system has ~207.5 GiB free disk space. Python 3.13 is installed, but PyTorch, Diffusers, Transformers, ONNX Runtime/DirectML, OpenVINO, Ollama, ComfyUI, FFmpeg, and local model files were not found. Hardware enumeration and free-memory figures are a snapshot, not a permanent machine specification.
- **Local generation assessment:** ComfyUI documents Windows Intel GPU packages and CPU mode. Its current Intel accelerator guidance centers on Arc/Core Ultra Arc graphics, so this 11th-generation Iris Xe is not verified as a supported GPU target. The machine is not a practical or verified local generation setup today: memory is already constrained, the GPU is shared-memory, and no engine/model is installed. CPU execution may be technically possible but would be slow and has not been measured. No runtime or weights were installed/downloaded.
- **Model/license/storage review:** Stable Diffusion 1.5 weights are approximately 4.27 GB for one common SafeTensors checkpoint; its OpenRAIL-M license has use restrictions that must be reviewed before commercial enablement ([model card](https://huggingface.co/stable-diffusion-v1-5/stable-diffusion-v1-5)). LCM-LoRA for SD 1.5 is 67.5M parameters and targets 2–8 sampling steps, but still requires the base model/runtime and does not remove this machine’s RAM/GPU limits ([LCM model card](https://huggingface.co/latent-consistency/lcm-lora-sdv1-5)). SDXL base is about 6.94 GB of weights and is a poor fit here ([model file](https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/blob/main/sd_xl_base_1.0.safetensors)). FLUX.1 schnell is a 12B-parameter model under Apache 2.0, but its weight/runtime requirements are far beyond this laptop’s practical capacity ([model card](https://huggingface.co/black-forest-labs/FLUX.1-schnell)). Stability’s community license also has a revenue threshold and terms that require review ([license](https://stability.ai/license)). These are candidate assessments only; none is installed or approved for product use.
- **Cloud option estimate, not activated:** fal FLUX.1 schnell Text-to-Image is listed at $0.003 per megapixel with billing rounded up to a whole megapixel. Illustrative outputs: 1080×1350 is 1.46 MP, approximately $0.006 each ($6/1,000); 1080×1920 is 2.07 MP, approximately $0.009 each ($9/1,000) ([pricing](https://fal.ai/models/fal-ai/flux-1/schnell)). fal FLUX.2 Flash Edit lists $0.005/MP for input and output, so a 1MP input plus 1MP output is approximately $0.01/run ($10/1,000) ([pricing](https://fal.ai/models/fal-ai/flux-2/flash/edit)). Actual schema, resizing, billing and prices may change. A cloud path would transmit prompts and source images to the provider and needs a server-only key, explicit customer consent/data controls, spending caps and approval before activation. No cloud adapter, key, account, call, or charge was created.
- Verification for this increment: `npx prisma generate` passed; `npm run lint` passed; `npx tsc --noEmit` passed; `npm run test:unit` passed (25 passed, 1 skipped because FFmpeg/ffprobe are not installed); `npm run test:tenant` passed (1 PostgreSQL 18.6 integration test, all migrations applied, 1 passed); isolated-output `npm run build` passed and included both generation job routes. The PostgreSQL test also verified renewal of an active generation lease. The first unprivileged PostgreSQL run could not connect to its loopback server in this workspace and timed out; rerunning the same requested test with temporary-localhost access completed successfully. The isolated build output was removed and the normal `.next` type references were restored; the existing development output was not touched.
- Browser walkthrough was not repeated: the earlier workspace loopback connection returned `EACCES`, and user instructions say not to repeat that blocked automation attempt. Other Design/Brochure/Presentation functionality and actual PDF/DOCX/PPTX structural tests remain in place; no unrelated studio feature was claimed as newly added in this increment.

## Creative layout variation reliability increment (November 2026)

- Replaced the client’s three independent creative-create requests with an authenticated `POST .../creative-designs/{designId}/variations` endpoint. The service locks and reloads the source creative inside the authorized workspace transaction, validates its current brand/image references, creates all three named editable layouts, and writes their usage references in that same transaction. A failure rolls back the full set; variations start without copied export outputs and are not labeled AI-generated.
- PostgreSQL tenant test verifies all three distinct alignment variants are persisted together, a cross-tenant request is denied, and the temporary variations and their usage references can be removed normally.
- Verification: `npm run test:tenant` passed against a temporary PostgreSQL 18.6 database; `npm run test:unit` passed (24 passed, 1 FFmpeg test skipped); `npm run lint` passed; `npx tsc --noEmit` passed; isolated-output `npm run build` passed and included the new route. Temporary build output was removed and the standard `.next` type references restored.
- Browser QA remains deferred because this workspace process is unable to connect to its own loopback listener (`EACCES`); this increment did not retry browser automation. The server’s actual listener state remains unknown.

## Creative, Design Export, and Template Studio milestone (implementation and artifact verification)

- Creative records and source/output assets remain workspace-owned and protected by tenant authorization/RLS. The editor now exposes bounded image zoom/pan crop controls, output aspect ratio/dimensions, text alignment and vertical placement, font choice, text scale, line spacing, padding, palette, logo placement, and saved brand styles. The preview uses an actual cropped image layer, overlay, and separate text/logo layers. Arbitrary drag/drop of every element and professional font uploads are not implemented.
- PNG export now runs on the server using Sharp, embeds authorized workspace images/logo, and renders the selected supported dimensions (1080×1080, 1080×1350, 1080×1920, 1920×1080, 1200×628, 1200×800). It is stored as a shared asset with creative usage linkage. It is conventional editable composition rasterized to PNG, not AI image generation.
- Added a workspace-scoped reusable template library. Creative and document templates are saved with editable JSON content, searched/listed by authorized workspace, applied in Creative and Design/Brochure/Presentation editors, and removable with template image references synchronized. A `TEMPLATE` asset-usage type is allowed by migration `202611220003_template_asset_usage`; RLS and reference-aware deletion behavior are tested. User-uploaded templates/fonts remain unavailable.
- Added real local export pipelines: PDF uses page objects, selectable text, vector shapes, JPEG image XObjects and A4 page boxes; DOCX is an OOXML Word document with editable paragraph text, page breaks, and separately embedded images; PPTX uses native OOXML slides with separate editable text boxes, shapes, and image objects on 16:9 slides. Export runs server-side only after a workspace-authenticated document load and uses private attachment responses. UI labels HTML separately from PDF/DOCX/PPTX.
- PDF limitation: the generator uses built-in Helvetica and a restricted text encoding; complex scripts/non-Latin glyph shaping and font embedding are not supported. It is a true fixed-layout PDF, but broad font fidelity is not claimed. DOCX and PPTX object structure is editable, but rendered layout has not yet been visually compared in Microsoft Office or LibreOffice.
- Tests create actual PNG/PDF/DOCX/PPTX bytes, check PNG dimensions and format, parse PDF page boxes/text/images/xref, validate Office package structures and separate PPTX object types. Generated files were opened by `pypdf`, `python-docx`, and `python-pptx`: 2 A4 PDF pages with extractable text, DOCX with 12 paragraphs and one inline image, PPTX with 2 slides and separate text/picture/shape objects. A generated PNG was opened and visually inspected; this was a synthetic solid-color source fixture, so it does not establish agency-quality results on varied photography.
- PostgreSQL 18.6 tenant/RLS test passed, including template create/list, cross-tenant denial, image usage tracking, and prevention of deleting an image still referenced by a template. The current unit suite reports 24 passed and one FFmpeg integration test skipped because FFmpeg/ffprobe are absent.
- Local checks: `npm run lint`, `npx tsc --noEmit`, `npm run test:unit`, `npm run test:tenant`, and `npm run build` passed. Production build used an isolated output directory and did not replace the development `.next` output. The app server’s availability at port 3000 could not be determined: the workspace process can open a loopback listener but gets `EACCES` connecting to its own listener; Windows process/CIM and port inspection are also denied. This demonstrates a local socket/process-isolation restriction in this execution environment, not whether the application server is running or whether its bind/firewall configuration is correct. Browser automation was intentionally not repeated.
- Hardware/provider assessment: this Windows device reports 8 GB RAM and an Intel i5-1135G7; GPU inventory was denied by Windows CIM. ComfyUI, model weights, FFmpeg/ffprobe, and LibreOffice were not found on PATH. No weights were downloaded, and no paid/cloud provider was activated. Real AI image generation remains unavailable until a compatible local host/model is installed and verified. The ComfyUI protocol fixture tests adapter behavior only.
- Remaining review: Office visual rendering/compatibility, PNG inspection with real photographs and across all dimensions, browser interaction/accessibility/responsive behavior, interactive freeform layer manipulation, non-Latin PDF typography, and real model generation are outstanding. Do not interpret parser acceptance as a substitute for visual Office rendering or browser acceptance.

## Storage Reliability Design (design baseline)

This section records the design baseline produced before implementation. It is not evidence that its full sequencing, reconciliation, or crash-safety behavior is implemented.

## Storage-operation journal milestone (implemented groundwork; not crash recovery)

This implementation supersedes the proposed enum spellings below: implemented kinds are `UPLOAD`, `REPLACEMENT`, `DELETION`, `ARCHIVE`, `RESTORE`, `RECONCILIATION`; implemented states are exactly `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`.

- Added Prisma enums and `AssetStorageOperation` with organization/workspace ownership, operation kind, state, idempotency key, affected asset/version IDs, internal source/destination storage key fields, checksum/size, JSON metadata, lease owner/expiry, attempt/max counts, retry time, timestamps, and fixed safe error code/summary fields.
- Added forced-RLS migration `202611200001_asset_storage_operations`. Idempotency uniqueness is scoped to `(organization_id, workspace_id, idempotency_key)`; a key can be reused in a different workspace without sharing an operation. RLS requires tenant context and organization membership; a composite workspace FK prevents mismatched workspace ownership.
- Added transaction-scoped operation creation, duplicate-key idempotent retrieval through `createMany(skipDuplicates)`, allowed state transitions, lease claims using `FOR UPDATE SKIP LOCKED`, expired-lease recovery, attempt limit handling, bounded batch size, and retry of failed operations.
- Added owner/admin-only `GET /asset-storage-operations` that returns a safe DTO without storage keys, metadata, lease details, or raw internal errors. Safe error summaries come from fixed allow-listed messages rather than exception text.
- **Scope boundary:** existing upload/replacement/archive/restore/delete flows do not create journal entries yet, by request. No filesystem operation sequencing, operation reconciler, cleanup task, durable worker, or failure-injection storage driver is implemented. The journal currently stores internal keys if callers provide them, but no public API returns those columns. This milestone alone does not make storage crash-safe.
- PostgreSQL tests cover migration, RLS with no tenant context, cross-workspace/tenant denial, duplicate idempotency, state transition rejection, concurrent row claims, expired lease reclaim, safe error summaries, retry metadata, owner/admin visibility, and attempt exhaustion. Tests use temporary PostgreSQL 18.
- Verification: `npm test` passed (15 unit tests passed, one optional FFmpeg actual-render check skipped because local binaries are unavailable; PostgreSQL tenant/journal integration passed); `npm run lint` passed; `npx tsc --noEmit` passed; production build passed using `.next-storage-journal`, then its temporary output and Next-generated config edits were removed. Migration tests applied all migrations to the ephemeral PostgreSQL test database; no production database was changed.

## Storage lifecycle integration (implemented; local recovery demonstrated with injected interruptions)

- **Upload:** creates/reuses a workspace-scoped journal operation before file work; writes to `.local-media/.staging`, verifies size and SHA-256, promotes to a UUID final key, and inserts the asset while completing the operation in one PostgreSQL transaction. Same-workspace duplicate content reuses the existing asset. Retries reuse the journaled destination and can verify an already promoted file.
- **Replacement:** journals each base-version/content-hash request; writes and verifies a separate file before opening the version transaction. The old current version stays current until the version-group lock, current-flag change, new version insert, and journal completion commit together. Older version files remain available as version history.
- **Archive/restore:** each transition has a journal entry; the version-group archive/restore state and operation completion are committed in one transaction. Repeated completed restore and already-archived calls return idempotently.
- **Deletion:** journals a deletion operation first, then checks usage references and other active storage operations under a version-group lock. It removes the asset row (the database tombstone point) before unlinking the file, while the processing journal retains the private source key. It rechecks references, treats an already-absent file as a retryable success, and completes the journal only after cleanup. A referenced asset remains untouched.
- **Orphan cleanup:** owner/admin-only `POST /organizations/{organizationId}/workspaces/{workspaceId}/asset-storage-reconcile`; dry run is the default. Actual cleanup requires a grace period of at least 24 hours (maximum 30 days), examines up to 100 items per run, creates a durable journal entry per cleanup item, includes stale staging files belonging to terminal operations, and rechecks workspace asset and active-operation references immediately before removal. Upload/replacement checks the active cleanup journal as a file lock. Repeated runs can finish a cleanup interrupted after unlink, including when the file is already absent.
- **Isolation:** all operation, reference, and cleanup lookups use the organization/workspace tenant context and forced RLS. Reconciliation reports only counts, operation IDs, and item kinds; it does not return storage keys or filesystem paths.
- **PostgreSQL verification:** `npm run test:tenant` passed against temporary PostgreSQL 18 after applying all migrations. It covers RLS and cross-tenant denial, upload recovery from expired leases after staging and after promotion, database rollback before upload commit, concurrent duplicate uploads, replacement recovery with the previous version still readable, identical concurrent replacements, archive/restore idempotency, reference-blocked deletion, deletion retry after the metadata tombstone and after physical unlink, dry-run preservation, workspace isolation, referenced-file protection, stale final/staging orphan removal, and retry after unlink-before-journal-completion interruption.
- **Unit verification:** `npm run test:unit` passed: 15 passed, 1 skipped because FFmpeg/ffprobe are not installed. `npx tsc --noEmit` and `npm run lint` passed after this lifecycle increment. Production build verification is recorded below after its run.
- **Recovery claim boundary:** injected failures and a manually expired PostgreSQL lease demonstrate that retry can recover the tested operation states. The suite does not forcibly terminate a Node process or simulate power loss, and this does not establish host/filesystem durability guarantees. There is no scheduled cleanup worker yet; an authorized admin must call the reconciliation endpoint. Legacy orphan files with no matching workspace asset or journal record are intentionally left untouched because workspace ownership cannot be proven safely.
- **Production build:** `NEXT_BUILD_OUTPUT_DIR=.next-storage-verify npm run build` passed on Next.js 16.4.6 with the new reconciliation route included. Next temporarily added isolated build type paths to `tsconfig.json` and `next-env.d.ts`; those generated references were restored to the project’s normal `.next` paths, and the isolated build output was removed. The existing `.next` development output was left untouched.

### Pre-journal inspection baseline (historical)

- `features/video-studio/media-assets.ts` owns local file paths, upload, hash dedupe, version replacement, content reads, usage CRUD, archive/restore, deletion, and render-export persistence. The shared asset service re-exports this video-named implementation.
- Upload and replacement write directly to the final UUID-based path before opening the tenant database transaction. On error they attempt `unlink`, but swallow cleanup failures. A process crash after the write can leave an untracked file.
- Duplicate lookup is workspace-scoped and backed by a partial unique hash index. A uniqueness failure is recovered by querying the winner inside that workspace.
- Replacement stores the new file before its row transaction, then locks the version group and changes the current version in the transaction. This keeps the previous database version current if the transaction fails, but does not journal or reconcile the prewritten file.
- Permanent delete commits the row deletion and only then unlinks the file. A crash or unlink failure can leave an untracked file. There is no retry record.
- Archive and restore update `archived_at` transactionally and do not touch files. Usage references have tenant keys and RLS. Download routes authorize membership and stream private files; Office formats are attachments.
- `VideoAsset.storageKey` is required and globally unique; legacy paths are flat `<uuid>.<extension>` names beneath `LOCAL_MEDIA_ROOT`. The migrations have forced RLS for assets and usages, but there is currently no storage-operation table, durable operation state, or orphan reconciliation process.

### Proposed journal schema

Add `AssetStorageOperation` with: UUID `id`; `organization_id`, `workspace_id`; nullable `asset_id`/`version_group_id`; `operation_type` (`UPLOAD`, `REPLACE`, `DELETE`, `RECONCILE_CLEANUP`, `ARCHIVE`, `RESTORE`); `status` (`PENDING`, `PROCESSING`, `COMPLETED`, `FAILED`, `CANCELLED`); opaque `source_storage_key` and `destination_storage_key`; `expected_sha256`, `expected_bytes`; a versioned, schema-validated metadata JSON payload (display name, MIME, size, checksum, tags, target asset/version IDs); idempotency key; attempt count and limit; lease owner/expiry; retry-after; safe error code/message; timestamps (`created_at`, `updated_at`, `started_at`, `finished_at`, `last_attempt_at`). Add unique `(organization_id, workspace_id, idempotency_key)` and indexes for pending/retry claims and asset lookup. Composite FKs must keep referenced asset/version and workspace in the same tenant. Force RLS and require tenant context for all client operations.

Do not store file bytes, access tokens, absolute paths, or raw exception stacks in the journal. Store only relative opaque keys and safe error categories. Keep detailed diagnostics in server logs correlated by operation ID, with secrets and user content redacted. Administrative visibility is organization-owner/admin scoped, workspace scoped, and reports safe error summaries only.

Use a separate `AssetStorageOperationKey`/reference registry only if required to account for every file independent of the asset row. Prefer the operation journal plus asset rows as the reference authority, with storage keys namespaced under organization/workspace directories for new files. The reconciler must use a service path that can enumerate exactly one workspace's DB references; it must never interpret an asset missing from the caller's RLS view as an orphan.

### Storage layout and sequencing

For new writes use private per-workspace roots: `<root>/<org-uuid>/<workspace-uuid>/.staging/<operation-uuid>.part` and `<root>/<org-uuid>/<workspace-uuid>/objects/<asset-uuid>.<ext>`. Resolve and verify every path remains beneath that exact workspace root; files are never exposed with permanent public URLs. Existing flat UUID files remain readable by the compatibility resolver during migration.

**Upload sequence**

1. Validate body size, MIME/package structure, checksum, metadata, workspace membership, and idempotency key before storage work.
2. In a short tenant transaction, check for a current unarchived matching hash in this workspace. If found, return it without creating a file. Otherwise insert `PENDING` journal row with final key, asset ID, checksum and immutable metadata. The unique workspace/hash index remains the concurrency authority.
3. Write to the operation-specific `.part` file using exclusive create, stream with size cap, flush/close, and verify file size and checksum. Mark operation `PROCESSING` using a compare-and-set/lease.
4. Atomically rename `.part` to final key within the same filesystem, then re-open and verify the final file. Cross-volume rename is forbidden; temp and final must share the workspace volume.
5. In one tenant transaction, create the `VideoAsset` row, clear its archived/tombstone state, and mark operation `COMPLETED`. If the hash unique index wins a race, retrieve the winner only in this workspace, mark operation completed as `DEDUPLICATED`, and enqueue the losing destination for safe cleanup.

The file is present before any committed asset row can reference it. A crash before step 4 leaves an operation-owned temp file; a crash after step 4 leaves an operation-owned final file but no asset row. Both remain protected by a live journal operation until recovery finalizes or marks cleanup. A DB commit error is ambiguous to the caller; recovery queries the idempotency key before repeating work.

**Replacement sequence**

1. Validate and stage under a new operation-specific key; never overwrite the old key.
2. Journal `REPLACE` before writing; write, flush and verify the `.part`; then rename to a new immutable final key.
3. In one tenant transaction, lock the version group, verify the requested base version is still current, insert the new version row, mark the former current version non-current, preserve its bytes and references, and complete the journal. Database constraints enforce one current, non-archived version.
4. On any pre-commit failure, leave the old current version and file untouched. Recovery finalizes only if the complete new file matches journal checksum and the operation's base version remains valid; otherwise it schedules the new file for cleanup after grace.

This gives atomic visibility at the DB transaction boundary; before commit, consumers still see the old current version. Concurrent replacements serialize by version-group row lock and compare-and-set on base version. A losing operation is a conflict, not an overwrite.

**Delete sequence**

1. In a transaction, lock the asset/version group, verify tenant ownership, no usage references, no render/export relation or other protected reference, and no active operation on that key. Create a `DELETE` journal row and transition the asset to a non-selectable `DELETE_PENDING`/tombstone state. A migration must add an explicit lifecycle state and make storage key nullable only after purge, rather than deleting the metadata row first.
2. Recheck references under lock; if any appeared, cancel deletion and restore the active state.
3. Unlink the physical object idempotently (`ENOENT` counts as already removed). Never unlink a key with an active operation or another version/reference.
4. In a transaction, set the tombstone's key null and storage state `PURGED`, mark journal complete. Retain a minimal audit/version tombstone per retention policy.

If the process crashes after tombstoning but before unlink, retry sees the journal and removes only the now-unselectable object. If it crashes after unlink but before final DB commit, retry sees `ENOENT`, then commits the purge. Active asset rows never serve a file in `DELETE_PENDING`; no user-facing record claims that its file is available. Physical deletion is always after logical retirement, and metadata remains recoverable until finalization.

**Archive and restore sequence**

These are DB-only journal events in the same transaction as the archive marker change. Archive preserves all versions, usage references, and bytes, removes the group from new selection, and completes the journal atomically. Restore locks the group, checks uniqueness/hash conflicts, clears archive markers atomically, and completes; conflicts roll back and leave it archived. Neither operation unlinks files. Retries use the same idempotency key and observe the existing final state.

**Cleanup/reconciliation sequence**

Cleanup is a journaled `RECONCILE_CLEANUP` operation created only after a candidate is shown by dry run and passes a grace period (recommend 24 hours, configurable only upward). Claim with `FOR UPDATE SKIP LOCKED` and expiring lease. Immediately before delete, query all asset versions, usage-linked rows, and active journal operations for the exact tenant/workspace/key in a transaction; lock relevant rows. If any reference/lease exists, cancel cleanup. Otherwise mark storage key `DELETE_PENDING`, commit, unlink idempotently, then finalize the cleanup journal and tombstone. Repeated runs are idempotent.

New per-workspace directories permit a workspace-safe scan. The reconciler only scans strict UUID object/temp naming under a workspace path it was authorized to reconcile. Legacy flat-root UUID files cannot safely be attributed by directory; initially they are inventory-only dry-run candidates and are not automatically removed. Cross-workspace/global cleanup requires an explicit system worker with a narrowly scoped DB role that can prove the key is not referenced anywhere. A normal workspace member must never delete a file merely because RLS hid another workspace's row.

### Idempotency, retries, status visibility

- Upload idempotency key should be client generated and stable for request retries; database uniqueness is `(org, workspace, key)`. Hash uniqueness is separately `(org, workspace, checksum)` for current active uploads. Hashes are never queried globally.
- Replacement idempotency includes target asset, base version ID, and client request ID. Duplicate requests return the already-created version; competing requests with a stale base return a conflict.
- Delete/archive/restore/cleanup use stable operation IDs and compare-and-set state transitions. Retry backoff is bounded (for example 5 attempts with exponential delay and jitter); exhausted work remains `FAILED` and is visible to workspace admins with a safe code and Retry action. Never retry permanent validation/reference conflicts automatically.
- Journal claims use a lease and `SKIP LOCKED`; expired `PROCESSING` leases return to `PENDING` only after checking file/DB state. Operation transitions are append-audited or timestamped; never expose keys, root paths, checksums, internal exceptions, or secrets through client APIs.

### Failure and recovery matrix

| Operation/stage | Injected failure or crash | Recovery and safety assertion |
|---|---|---|
| Upload before journal commit | DB unavailable | No file has been written; client retries same idempotency key. |
| Upload after journal commit, before write | Process stop | Reconciler claims pending op; no asset row exists; retry upload body if available or fail safely and retain operation. |
| Upload partial write | disk full/process stop | `.part` is operation-owned; verify length/hash; resume only if resumable chunks exist, otherwise mark cleanup and delete after grace. |
| Upload after rename, before asset transaction | process stop/DB failure | Journal protects final file; retry verifies checksum then finalizes asset row or safely cleans after explicit cancellation. |
| Upload transaction committed, response lost | network failure | Same idempotency query returns committed asset; do not create second row/file. |
| Concurrent same-hash upload | unique-index conflict | Winner is fetched within same workspace; loser op is completed as deduped; cleanup rechecks no asset/op uses losing key. |
| Replacement write/rename failure | disk/permission/process failure | Old current row and bytes unchanged; failed candidate remains journaled for retry/cleanup. |
| Replacement after rename, before DB commit | crash | Old version remains current; recovery verifies candidate and commits once or schedules candidate cleanup. |
| Concurrent replacement | two requests | Row lock/base-version CAS permits one; the other reports conflict; exactly one current version. |
| Archive/restore DB failure | transaction rollback | No partial archive state and no file operation. Retry sees prior state or committed operation. |
| Delete before logical tombstone | DB failure | File untouched; asset remains selectable. |
| Delete after tombstone, before unlink | crash | Asset no longer selectable/servable; retry performs unlink. |
| Delete after unlink, before DB finalization | crash | Tombstone and journal remain; retry treats missing file as success then nulls key/finalizes. |
| Cleanup candidate becomes referenced | concurrent attach/reference | Final reference check/lock cancels cleanup; referenced bytes remain. |
| Cleanup after delete, DB finalization failure | crash | cleanup op remains; retry checks missing file and finalizes; no active asset row points to it. |
| Filesystem read/permission error | EACCES/I/O error | Operation remains retryable/failed with safe error code; do not mark completed or silently discard journal. |
| Cross-workspace scan | guessed IDs/path | Auth/RLS and workspace-root path checks hide/reject; no file is removed from a workspace not being reconciled. |

### Failure-injection test plan

Use a `StorageDriver` interface (write stream, fsync/close, rename, stat/read, unlink, list) with a deterministic faulting fake for unit tests and real temp directories for integration tests. Inject database faults using transaction hooks/temporary PostgreSQL constraints or terminating the test transaction at named checkpoints. Every test asserts DB rows, journal state, byte hashes, and filesystem inventory—not just HTTP status.

1. Upload: fail before journal insert; after journal commit; mid-write; close/fsync; rename; after rename; during asset insert; after commit/before response; and cleanup unlink. Restart/reconcile each crash stage; assert retry idempotency and no active row without a verified file.
2. Replacement: fail write, rename, version transaction, and response; run two concurrent replacements; ensure old file remains readable until new version commit and that only one current version remains.
3. Delete: fail tombstone transaction, unlink, and final transaction; inject a reference between initial request and final check; prove retry never removes a referenced object.
4. Archive/restore: fail each DB commit; test duplicate hashes on restore and preserve archived bytes/usages.
5. Dedup: N simultaneous same workspace uploads and same hash across two workspaces; assert one winner per workspace only, no cross-tenant ID/hash disclosure, and loser files eventually cleaned.
6. Reconciliation: dry-run is read-only; test fresh and stale `.part`, orphan object, committed object, active/expired operation lease, legacy flat file, and a file referenced from another workspace. Run twice and assert idempotency.
7. Tenant/RLS: users with/without membership, cross-org guessed operation/asset IDs, worker role without tenant context, and workspace-scoped cleanup path traversal.
8. Operational API: only owner/admin can list/retry operations; member cannot see operation details; response omits absolute paths, storage keys, raw exception strings and secrets.

### Migration and compatibility risks

- Add journal tables, enums/check constraints, indexes, forced RLS policies, and composite workspace FKs in additive migrations first. Backfill version references and operation defaults without changing existing asset IDs.
- Add asset lifecycle/storage-state columns and nullable key only after code can read legacy rows. Keep old columns/flat files readable through a compatibility resolver. Do not bulk move files before a tested, resumable migration inventory exists.
- Existing video render jobs reference exports by `output_asset_id`; delete/retention must respect those references. Existing project deletion currently cascades `video_assets` metadata and then deletes files in service code; convert this to journaled cleanup before claiming reliable deletion.
- Preserve `/video-assets` and generic `/assets` response shapes and private range-download behavior. Keep legacy UUID keys valid while new writes use workspace namespacing. Never expose the new journal keys in API responses.
- Migration rollback must not drop journal history or delete files. Recovery migrations should be forward-only and safe to re-run.

### Unresolved decisions

- Retention period and whether permanent purge is allowed for versions referenced by historical exports.
- Whether reconciliation is a manually invoked owner/admin action initially or a background process; local development lacks a durable scheduler today.
- Operation retry budget and default grace period (design suggestion: five attempts, 24-hour minimum cleanup grace).
- Whether strict package validation remains synchronous at 100 MB or moves to a bounded worker; current validator inflates entries synchronously under caps.
- PDF validation remains basic screening; a real parser and malware scanner are not selected. Do not claim malware protection.
- Legacy flat files can only be cleaned automatically after a global reference inventory is proven; initial safe mode is dry-run only.

## Latest increment: private video source media and renderer capability detection

### Shared Asset Library Phase 2 in progress

- Added metadata fields for descriptions, tags, version grouping/number/current status, a partial workspace-scoped hash index for current uploaded files, and an RLS-protected polymorphic usage-reference table. Added matching Prisma migration `202611190001_shared_asset_metadata`.
- Upload signature detection now recognizes PDF and Office Open XML DOCX/PPTX packages by ZIP signature and expected internal entries. DOCX/PPTX remain download-only; no document preview/rendering is claimed. The shared upload path accepts existing image/video/audio plus these document types.
- Workspace asset listing now supports name search, MIME category filters, and tag filters. Uploads check the hash inside the authorized workspace transaction and reuse an existing current upload with the same checksum; the just-uploaded temporary copy is removed after reuse.
- **Not yet stable/complete:** replacement/version APIs, usage-reference CRUD, usage-aware deletion, content-type-specific size policies, duplicate race recovery, document malware/decompression-bomb defenses, studio integrations, and concurrent-operation tests remain. Do not treat Phase 2 as complete until these are implemented and tested.

### Lifecycle follow-up increment

- Added bounded ZIP central-directory validation for DOCX/PPTX without extracting files: maximum 300 entries, 100 MiB compressed input, 200 MiB total expanded content, 32 MiB per entry, 100:1 ratio, CRC validation, supported compression methods only, duplicate/path/traversal/symlink rejection, OOXML required-part checks, and macro/embedding/ActiveX/customUI rejection. PDFs require a header, catalog marker, and EOF marker. These checks are structural screening, not malware scanning; document preview remains disabled.
- Added version replacement with temporary file staging, a transaction row lock, current-version partial unique index, rollback cleanup, history listing, and predecessor promotion when the current version is deleted. Added authenticated version/delete/usage routes.
- Added idempotent, tenant-scoped usage upsert/list/remove and reference-aware delete conflict. File removal is performed only after the database confirms there are no usage references; a filesystem removal failure can leave an unreferenced orphan file for later cleanup, but cannot leave a database row pointing at a missing file.
- Concurrent duplicate upload recovery uses the workspace hash unique index and fetches the winning row after a uniqueness conflict. PostgreSQL integration coverage now exercises simultaneous identical uploads, simultaneous version replacement, usage idempotency, referenced deletion blocking, cross-workspace hiding, and version history.
- Tests still do not inject database/storage failures or validate all archive edge cases (Zip64, data descriptors, malformed PDFs, and adversarial Unicode names); the validator intentionally rejects unsupported layouts. No malware scanning is configured. Do not claim the archive pipeline provides a complete antivirus guarantee.
- Added archive/restore lifecycle routes. Archiving marks every version in a group, preserves file bytes and usage references, and removes that group from current asset selection. Restoration clears the archive marker in one transaction; hash/current-version uniqueness conflicts roll the whole restoration back. Deletion remains a separate permanent action and is blocked when usage references remain.
- DOCX/PPTX validation supports single-disk ZIP archives using stored/deflate entries, standard 32-bit central directory records, required `[Content_Types].xml`, `_rels/.rels`, and main document/presentation XML. ZIP64, unsupported compression, encrypted entries, embedded binaries, and ambiguous structures are rejected. This is bounded structural validation, not full OOXML conformance or malware scanning. PDF validation remains header/catalog/EOF screening only, not a PDF parser.
- Failure recovery is still incomplete: uploads/replacements stage a physical file before database commit and attempt cleanup on failure, but cleanup errors are currently swallowed; no durable operation journal or orphan reconciliation worker exists. I did not add failure-injection tests for post-write/post-commit/rename/removal failures. Thus Phase 2 remains open and must not be called complete.
- Verification for this follow-up: `npm run lint` passed; `npx tsc --noEmit` passed; `npm test` unit portion passed (15 passed, 1 FFmpeg integration skipped because FFmpeg/ffprobe are unavailable); PostgreSQL tenant suite passed after correcting two issues found during test runs (SELECT row-lock method and predecessor promotion); production `npm run build` passed in `.next-assets-phase2`, whose temporary output and generated TypeScript config changes were removed afterward. PostgreSQL migration tests apply all migrations to an ephemeral PostgreSQL 18 database; no production database was modified.

### Shared workspace asset API slice

- Added a studio-neutral asset service boundary and authenticated `/assets` list/upload/content routes. Video Studio now uses these routes; the prior `/video-assets` endpoints remain available so existing integrations continue working.
- The current persisted asset table and storage lifecycle are reused, so a supported upload is workspace-wide and can be referenced by future studios without another upload. Files remain private, served through authenticated no-store routes with byte-range support and checksum/integrity checks.
- This is an incremental API generalization, not the complete shared asset manager yet. Supported uploads remain JPEG/PNG/WebP, MP4/WebM, and MP3/WAV/OGG/FLAC, up to 100 MB. PDF/DOCX/PPTX, fonts, user templates, asset tagging/search, version history, duplicate detection, and cross-studio usage references are still open work; unsupported types are rejected.

### Local/open-source provider investigation (not installed or enabled)

- **Hardware (re-verified):** HP Laptop 15s, Intel i5-1135G7 (8 threads), ~7.65 GiB RAM, Intel Iris Xe shared graphics, no CUDA/`nvidia-smi`. Not a practical local AI-video host.
- **Media assembly (verified):** Project-local FFmpeg/ffprobe 9.0.2 under `.tools/` with libx264/aac/drawtext/overlay/amix. Actual MP4 tests cover HD portrait, Full HD landscape, music, logo, clip trim, caption cues, and queued worker EXPORT. Review LGPL/GPL obligations before redistributing binaries. See [FFmpeg license](https://github.com/FFmpeg/FFmpeg/blob/master/LICENSE.md).
- **AI video:** Wan2.1 is a candidate Apache-2.0 adapter, but its 1.3B option lists ~8.19 GB VRAM — above this laptop’s total RAM and without CUDA. LTX Desktop expects NVIDIA CUDA. **No weights downloaded.** Cloud AI video needs paid credentials and explicit approval. See [Wan2.1](https://github.com/Wan-Video/Wan2.1).
- **Speech:** Kokoro-82M is a candidate English TTS experiment (Apache 2.0) and does not cover Indian languages alone. **Requires explicit approval before downloading weights.** Not installed. See [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M).
- **Presenters/avatars:** No feasible local avatar stack on Iris Xe without large downloads and separate licensing. Presenter settings remain preferences-only.
- **Image generation:** ComfyUI remains optional/local later; this machine is memory-constrained and no model is installed.
- **Decision:** ship the strongest conventional FFmpeg production path; keep AI/speech/presenter capabilities honestly blocked until approved providers or hardware exist.

### Verification from the latest source changes

- `npm run lint` — passed.
- `npx tsc --noEmit` — passed.
- `npm test` — passed: 12 unit checks and the real PostgreSQL tenant/worker queue test; one actual-MP4 integration test skipped because FFmpeg and ffprobe are absent.
- `npm run build` — passed in `.next-video-validation`; the temporary output was removed and Next.js's automatic TypeScript config edits were restored.
- Existing development server at `http://localhost:3000/` — returned HTTP 200 after the build. It was not stopped.

- Added workspace-scoped source asset upload/list/content endpoints for JPEG, PNG, WebP, MP4, WebM, MP3, WAV, OGG, and FLAC. Uploads are limited to 100 MB, checked against file signatures (not only browser MIME), stored outside `public`, assigned random server-side names, and protected by an SHA-256 integrity check when served.
- Added a `video_assets` table with workspace/project foreign keys, forced PostgreSQL RLS, category and size checks, original filename metadata, uploader, and checksum. Scene references are checked against same-workspace assets; the UI offers upload and scene selection.
- Added a local FFmpeg adapter that requires working FFmpeg, ffprobe, and an H.264 encoder before declaring the local conventional-media renderer available. It performs capability discovery only; it does not generate AI media.
- Added the conventional-media FFmpeg rendering engine: scene image/video inputs, configured aspect ratio and resolution, cut/fade transitions, scene titles, narration captions, optional user music mix, progress parsing, cancellation, atomic output staging, and ffprobe checks for file size, dimensions, duration, and requested audio stream. This engine assembles user-supplied media; it does not generate AI video, images, or speech.
- Added an opt-in durable worker (`npm run video:worker`) with a separate non-bypass PostgreSQL login that can claim/update queue columns only. Job leases recover work after a worker crash by restarting from saved source assets; active jobs report progress, honor cancellation, create export asset history, and expose a range-streamed browser preview/download after ffprobe validation. The role setup SQL grants only queue and RLS-subquery columns; it grants no customer content columns. PostgreSQL integration tests exercise the real claim operation and confirm the worker cannot read project content or tenant rows without context.
- Extracted `features/video-studio/process-video-render-job.ts` so the same claim→assemble→persist path runs from the worker and from automated tests. `tests/video-worker-export.test.ts` boots embedded PostgreSQL, enables `VIDEO_RENDER_WORKER_ENABLED`, uploads workspace scene/voice assets, queues a job, processes it through the worker role, and asserts a private EXPORT MP4 (H.264 720×1280, ~10s) plus cancel/retry/failure recovery. The suite skips only when FFmpeg/ffprobe are unavailable.
- Project-local FFmpeg under `.tools/` is discovered automatically. To run the worker against a developer database: apply `prisma/video-worker-role-setup.sql`, set `VIDEO_RENDER_WORKER_ENABLED=true` and `VIDEO_WORKER_DATABASE_URL` in `.env.local`, then `npm run video:worker`. No paid provider is used.
- Conventional Video Studio production increment: clip end trim + short-clip policies; timed caption cues; structured research claims (`research_claims` migration); PPTX slide-image import API; manual long-video highlight builder; mode readiness gating; export preview UI. Actual-file evidence now includes Full HD 16:9 with music+logo. Unit suite: 42 passed with FFmpeg present; worker export suite passed.
- Video Studio conventional production increment: clip end trim + short-clip policies; timed caption cues; structured research claims (`research_claims` JSON migration); PPTX slide-image import API; manual long-video highlight scene builder; mode readiness gating before queueing; export preview panel and mode-aware UI. Actual-file evidence now includes Full HD 16:9 with music+logo and PPTX raster extraction unit coverage. Unit suite: 42 passed / 0 skipped for FFmpeg-present runs.
- Added unit coverage for supported signatures, size policy, and unavailable executable detection, plus PostgreSQL-backed upload, scoped retrieval, cross-tenant rejection, and RLS checks.

### Manual media review checklist

1. Upload a small valid image/audio/video file while signed in; confirm it appears in the workspace library and can be assigned to a scene.
2. Open the asset content URL while signed in and confirm bytes match the source; sign out and confirm it returns 401.
3. In another organization, try the same asset ID and confirm it is not found.
4. Try a renamed non-media file, a zero-byte file, and an upload larger than 100 MB; each must be rejected without creating a database record or leaving a stored file.
5. When FFmpeg is installed and the worker is configured, verify version, H.264 encoder, drawtext, ffprobe, and actual output-file playback. Then review scene order, title overlays, transitions, aspect ratio/resolution, audio duration/mix, subtitle timing, export integrity, and retry after an interrupted render.

## Current increment: Content, Template/Design, and Video Studio foundations

### Completed

- Added a PostgreSQL project record owned by both an organization and a workspace.
- Added authenticated project create/list/delete APIs. Each request checks the signed-in user's membership and uses transaction-local tenant context. PostgreSQL RLS protects project rows even if a caller guesses another project's ID.
- Added workspace brand profile create/list/edit/delete APIs. Owners/admins can manage brand context; members can read it. Both application checks and PostgreSQL RLS enforce those boundaries.
- Added a workspace-open link to the existing organization/workspace page. The dashboard uses real server storage after a workspace is selected.
- Added a safe import control for existing browser-local projects. It copies in batches, uses each old local ID for duplicate prevention, reports invalid records, and never modifies or removes the browser copies.
- Added a brand profile editor to each workspace card with loading, error, success, and empty states.
- Added reusable workspace-project and brand context to content drafts. Drafts can be linked to records from the same workspace only; foreign-project links are rejected in both application checks and PostgreSQL RLS.
- Added an end-to-end Content Studio generation workflow: universal brief, optional project/brand context, provider adapter, saved draft, editing, and usage metadata. Manual drafting still works without a provider.
- Added a development-only deterministic sample adapter that labels every result as not AI generated, and an optional loopback-only Ollama adapter for local generation. No paid provider is configured or called; the demo is blocked in production.
- Added an authenticated provider-status endpoint that checks workspace membership and does not disclose local service URLs or model configuration.
- Added provider adapter tests and a real-PostgreSQL generation persistence test, including workspace context association and cross-tenant rejection.
- Began the Design/Template Studio as a full-stack slice: workspace-owned multi-page documents, three editable formats (brochure, social carousel, presentation), saved template style, live page preview, edit/delete, and editable HTML export/print support.
- Added a forced-RLS `design_documents` table and tenant-scoped create/list/update/delete APIs. Page count and text lengths are validated by the backend, and the UI reports loading, error, and success states.
- Added real PostgreSQL tests for design document create/list/update/delete and cross-organization denial/RLS visibility.
- Added a searchable, categorized starter template library for company profiles, product/service brochures, flyers, social carousels, advertisements, pitch decks, reports, and catalogues. Users can preview, customize, save, and duplicate workspace designs.
- Added optional workspace brand association to design documents. Service checks and the RLS policy reject an attached brand from another workspace; duplicates preserve their brand link.
- Added the first workspace-backed Video Studio. It persists a creative brief, duration, purpose/type/style, audience/industry/location/language, aspect ratio and requested resolution, editable script, ordered storyboard scenes, voice/presenter/subtitle/music/branding settings, and render-request records.
- Added video-project create/list/update/delete APIs, membership checks, forced RLS tables, and validation for 10–1800 second duration, scene counts/durations, voice controls, colors, and target formats. Render request keys are idempotent. The app supports safe cancellation and retry state transitions, but explicitly leaves jobs waiting when no verified renderer exists.
- Added provider capability contracts/status for AI video, image, and speech. No AI video/image/speech generation or synthesis provider is configured. A conventional local-media FFmpeg engine exists but is unavailable until the required local tools are installed. The Content Studio’s local Ollama adapter remains separate; no paid provider is enabled.
- Added unit tests for video brief validation and capability honesty, and PostgreSQL coverage for render request deduplication, cancellation, retry, and cross-tenant video isolation.
- Preserved the original root dashboard and its localStorage create/list/delete behavior for visits without a selected workspace.
- Changed the workspace project form to default to General Business and accept any typed industry name. Removed Real Estate-specific examples.
- Made the dashboard state clearly that AI generation, social publishing, and analytics are not connected. A saved project is a configuration, not a generated deliverable.
- Updated the product vision, roadmap, and setup notes to match the master product direction and this implementation status.

### Database changes

- Added `projects`, `brands`, and `content_drafts` tables with organization/workspace keys and timestamps.
- Added a workspace-scoped legacy project ID and unique index for safe import retries.
- Added nullable project and brand links plus generation brief, tone, platform, provider, and token metadata to content drafts.
- Added tenant-scoped JSON page data for editable design documents.
- Added workspace-owned video projects and render jobs with tenant keys, idempotency constraints, progress/state fields, scene and voice settings as JSON, and forced RLS policies.
- Added video asset metadata with same-workspace composite foreign keys, upload size/category checks, forced RLS, and output asset linkage. Local bytes live outside the public directory under a random storage key.
- Added durable render queue ownership, requester identity, attempt scheduling, expiring worker leases, and output asset references. A separate worker role receives only queue metadata and supporting row-level-filtered keys; it cannot read content columns.
- Added a nullable design-to-brand association, verified against workspace scope in application logic and RLS.
- Added forced row-level security and membership/role-aware policies for project, brand, and content draft records.
- Added composite foreign keys that prevent records from pointing to a workspace in a different organization.

### Verification

- `npm run db:generate` — passed.
- `npm run lint` — passed after the new endpoints and UI were added.
- `npm run db:generate` — passed.
- `npm run lint` — passed after the Template Studio components were added.
- `npm test` — passed after the video and brand-link migrations: 9 unit tests plus the temporary real PostgreSQL 18.6 RLS suite, covering import retries, content generation context, design create/update/duplicate/delete and brand association, video request idempotency/cancel/retry, cross-tenant data, roles, and pool-context reset.
- `npm run build` — passed from an isolated copy, including TypeScript, static generation, and new route collection. The running development server's `.next` output was not changed by the production build.
- `npm run db:migrate` — migrations 005–009 applied to the disposable local development database.
- Local HTTP smoke check — dashboard returned `200`; a signed-out Video Studio provider-status request returned `401`. Video and template browser interaction has not received a visual end-to-end walkthrough yet.
- Latest run: `npm test` — passed (12 unit checks, 1 FFmpeg actual-file integration test skipped because FFmpeg/ffprobe are absent, and the fresh real-PostgreSQL 18 tenant/RLS suite passed). The PostgreSQL suite also verifies an isolated worker role claims jobs and cannot read project content or tenant rows without context.
- Latest run: `npm run lint` — passed with no warnings; `npx tsc --noEmit` — passed.
- Latest run: `npm run build` — passed using a separate `.next-video-validation` output directory so the existing development server could keep its `.next` data. The output directory and generated config references were cleaned/restored afterward.
- Read-only request to the existing `http://localhost:3000/` development server — `200`; the server was not stopped.

### Limitations and next work

- Imported browser-local projects remain in localStorage by design; users can retry imports safely to reconcile any batches that were interrupted.
- The dashboard without an explicitly opened workspace still uses localStorage. Workspace switching is explicit from the `/workspaces` page.
- The deterministic demo is only a workflow test, not AI generation. Real local generation requires the user to install/run Ollama and select its model; no service was activated here.
- Generated drafts are saved and editable, but review/approval history, campaigns, credits and hard usage caps, actual AI image/voice/video providers, DOCX/PPTX exports, publishing, analytics, CRM connectors, billing, and cloud deployment remain unimplemented.
- Design Studio now has a real template library and workspace persistence, but it remains an early editor. Advanced page composition, image placement, professional typography controls, verified PDF/DOCX/PPTX pipelines, and slide-specific export are incomplete.
- The local scene renderer and opt-in durable worker are implemented, but remain unverified against actual FFmpeg output because the required binaries are absent. The queue, progress, cancellation, recovery, export records, and preview/download UI are connected in code, but no actual render has run on this machine. Voice synthesis, AI image/video generation, and presenter generation remain unavailable.
- Actual file playback, visual title/caption review, audio synchronization, scene-order sample verification, resolution export, and encoding failure recovery remain blocked until FFmpeg/ffprobe are installed and the local worker is configured.
- Next: install or point to a local FFmpeg build (no payment required), then run the existing actual-file test and manual playback review. Resolve any encoder/filter issues, then continue professional Design Studio page composition and verified DOCX/PPTX/PDF export work without claiming unverified formats.

### Video Studio core workflow increment (November 19, 2026)

- Kept all eight required video modes visible in the Studio and in [REQUIREMENT_CHECKLIST.md](./REQUIREMENT_CHECKLIST.md). The UI separates conventional media assembly from AI video generation; FFmpeg is never described as an AI provider.
- Added a distinct asynchronous AI-video provider contract for capability reporting, submission, job polling, cancellation, and streamed output. No adapter/provider is configured, so AI scene generation, image/video transformation, AI enhancement, and AI presenters remain unavailable.
- Added persisted, human-maintained research/fact/source notes and a PostgreSQL migration. The UI clearly says the app does not browse or independently verify those claims.
- Added workspace-library controls for recorded voiceover clips per scene and brand-logo image selection. Scene audio is validated as workspace audio, delayed to its scene's timeline position, trimmed at that scene boundary, mixed with optional user music, and given a separate volume. This uses uploaded recordings; text-to-speech remains unavailable.
- Video projects now synchronize shared image/audio/music/logo usage references transactionally. New Video Studio uploads enter the reusable workspace library. Deleting a project detaches assets still used by another project/studio and only removes unreferenced project-owned uploads; existing Video Studio asset routes remain available.
- Unit evidence: `npm run test:unit` — 33 passed, 0 failed, 1 actual-MP4 integration test skipped because FFmpeg/ffprobe are not installed. Tests cover the eight-mode inventory, provider separation, backward-compatible defaults, and audio-filter timing/mix construction.
- PostgreSQL evidence: `npm run test:tenant` — passed on temporary PostgreSQL 18.6, including application of the research-notes migration, cross-tenant denial, saved voice/logo references, deletion blocking while referenced, preserving an asset used by another project, and deleting an unreferenced project upload.
- `npm run lint` and `npx tsc --noEmit` passed after the final code changes. `npm run build` passed with Next.js 16.4.6, including TypeScript, static page generation, and API route collection, using `.next-video-final` as an isolated output directory. Its generated TypeScript references and output directory were restored/removed afterward; the existing `.next` directory was not touched.
- **Not verified:** no MP4 was generated in this environment. Actual audio synchronization, playback, captions, scene order, logo placement, transitions, dimensions, encoding recovery, 4K, and 30-minute output require a verified FFmpeg/ffprobe runtime. No AI provider, paid service, model weights, or cloud resource was activated.

### Video project history increment (November 19, 2026)

- Added the `VideoProjectVersion` table and additive PostgreSQL migration `202611240003_video_project_versions`, with organization/workspace ownership, a composite parent relationship, unique per-project version numbers, and forced RLS. Added `VIDEO_VERSION` to the asset-usage constraint.
- Every successful video-project save creates an immutable snapshot of the brief, research notes, script, storyboard, settings, and selected workspace assets. Updates lock the project row before choosing the next version number, so simultaneous saves serialize rather than collide.
- The migration does not manufacture history for projects that existed before it. Their next successful save starts their version sequence; earlier states cannot be reconstructed retroactively.
- Added workspace-authorized history listing and restore APIs. The screen shows version date/title/scene count and asks before replacing unsaved form edits. Restoring a snapshot revalidates its fields and current same-workspace assets, then saves the restored state as a new version.
- Historical versions maintain asset usage references, so an asset used by an earlier snapshot cannot be deleted while that history remains. Deleting the project transactionally removes its own current and historical usage references before project-owned storage cleanup; files with references elsewhere remain attached to the workspace.
- PostgreSQL evidence: `npm run test:tenant` passed against temporary PostgreSQL 18.6 after applying migrations. Coverage includes first/edit version creation, restore of both empty-media and media-backed snapshots, retained historical asset protection, cross-organization list/restore denial, two concurrent saves producing contiguous versions, and removal of snapshot-only usages on project deletion.
- Other verification: `npm run test:unit` — 33 passed, 0 failed, 1 actual-MP4 render test skipped because FFmpeg/ffprobe are unavailable. `npm run lint` and `npx tsc --noEmit` passed. `npm run build` passed on Next.js 16.4.6 with `.next-video-history-build` as an isolated output directory; generated TypeScript references were restored and that directory removed without touching `.next`.
- **Scope limit:** this is editable project history, not rendered-video versioning, AI video generation, or proof of video playback. All eight required modes remain on the checklist. FFmpeg/ffprobe are absent, no actual MP4 was produced this increment, and no AI-video, speech, paid, or cloud provider was activated.

## Current active increment: Video Studio local production verification (November 19, 2026)

This increment remains Video Studio-only. It does not mark the module complete.

### Changes made

- Added persisted `creationMode` to video projects, with a PostgreSQL check constraint and a backward-compatible default of `text-to-video`. All nine cumulative modes stay distinct: the previous eight plus Image Sequence-to-Video. Workspace authorization and RLS continue to apply.
- Added practical scene actions for add, reorder, duplicate, and delete, plus a duration-weighted timeline and validation boundaries. Fixed the malformed scene legend structure and removed duplicated move/remove controls. Long duplicated scene titles remain within the database/API's 120-character limit.
- Added saved per-scene original-clip-audio controls. Legacy projects default this option off; selecting a still image turns it off automatically. The renderer probes a selected video clip for an audio stream, mixes it at the chosen volume and scene offset, and returns a clear error if the option is on but that clip has no audio.
- Added a project-local FFmpeg detector shared by the capability screen and renderer. An explicit environment path takes priority; otherwise it finds the pinned Windows developer installation under ignored `.tools/`, then falls back to `PATH`. This does not modify system `PATH` and does not activate the background worker.
- The renderer now prefers an installed sans-serif font (or `FFMPEG_FONT_PATH`) rather than relying on FFmpeg's default serif font. It still falls back to the platform's FFmpeg font behavior if no candidate is present.
- Added `scripts/setup-local-ffmpeg.ps1`, a project-local setup for Gyan FFmpeg 9.0.2 Essentials. It checks the archive SHA-256 (`60f467265b1e312373dbcd92200c2618a74850f98d3d078e94296bb3fa2047ba`), checks archive extraction paths, verifies `ffmpeg.exe`, `ffprobe.exe`, `libx264`, and `drawtext`, and only sets process-local path variables. `.tools/` and `.local-media/` are ignored.

### Actual file evidence

- `npm test` passed: Prisma client generation, 38 unit tests, and the real PostgreSQL 18.6 tenant/RLS integration test passed. The actual MP4 integration test ran rather than skipping. `npm run lint`, `npx tsc --noEmit`, and the production build also passed.
- The latest retained acceptance artifact is `.local-media/video-acceptance/two-scene-portrait-1795072283014.mp4` (173,914 bytes). `ffprobe` reported H.264, 720×1280 portrait, 30 fps, AAC mono at 44.1 kHz, and 10.000 seconds. `ffmpeg -v error -i <file> -f null -` decoded the entire file without errors.
- The real fixture contains a five-second source video clip with an 880 Hz tone, followed by a still image, plus a five-second 440 Hz recorded voiceover on the first scene. The automated test decoded the output and measured both frequencies in the AAC audio mix, then detected silence at the five-second scene boundary. It also sampled frame pixels to confirm clip/image scene order.
- Two extracted PNG frames were inspected visually: the first frame shows the clip scene, the second the image scene; both show readable bold sans-serif titles, captions, and a contrasting brand label. This is a local synthetic acceptance fixture, not an AI-generated output or a customer workspace export.
- This verifies one HD portrait conventional clip-plus-image assembly. It does **not** verify a customer workspace job, the background worker-to-asset pipeline, music, a selected logo image, Full HD, 4K, 30-minute renders, other output aspect ratios, failure recovery after a worker interruption, or a full UI/browser playback walkthrough.

### Hardware and provider assessment

- Current Windows machine snapshot: Intel Core i5-1135G7, 8 logical processors, 8,215,093,248 bytes RAM (~7.65 GiB) with about 707 MB free during this turn, Intel Iris Xe integrated graphics (shared memory; no dedicated VRAM), Python 3.13, and about 222 GB free C: disk. PyTorch, ONNX Runtime, ComfyUI, Ollama, Piper, and local video/image model files are absent. These are time-specific observations.
- Wan2.1's official repository says its T2V 1.3B option requires 8.19 GB VRAM and is intended for 480p; this laptop has no dedicated CUDA GPU and less total RAM than that VRAM figure, so a local install is not realistic. Wan's repository says its models use Apache 2.0, but dependencies and model/data terms still need separate review before product distribution. No weights were downloaded. See [Wan2.1](https://github.com/Wan-Video/Wan2.1).
- LTX Desktop's current local guidance expects NVIDIA CUDA and substantial VRAM/RAM, with large model storage. It does not make this Intel Iris Xe laptop a supported local generation host. See [LTX Desktop system requirements](https://github.com/Lightricks/LTX-Desktop).
- MuseTalk is an optional lip-sync/presenter component, not a general text-to-video generator. Its own repository reports a Windows RTX 3050 Ti 4 GB test, but also relies on other model components with separate terms and has known visual limitations. It is not installed or connected. See [MuseTalk hardware and license notes](https://github.com/TMElyralab/MuseTalk).
- Piper's code is GPL-3.0-or-later, and voice rights depend on each model's full training lineage; its own licensing guide highlights common voices with non-commercial dataset restrictions. No Piper engine or voice was installed, and Indian-language/accent coverage has not been cleared. See [Piper voice licensing](https://github.com/OHF-Voice/piper1-gpl/blob/main/docs/LICENSING.md).
- The downloaded Gyan FFmpeg build has GPL-enabled components. Its use for local development testing is confirmed; redistribution with the commercial SaaS is not approved by this report. Review the exact build configuration and [FFmpeg licensing guidance](https://ffmpeg.org/legal.html) before packaging it.
- No AI provider, paid API, cloud service, production credential, or model weights were activated. No cloud cost was incurred.

### Outstanding Video Studio work

- The AI video adapter has no configured implementation or provider job path; all true generated motion, video-to-video, AI enhancement, and AI presenters remain blocked by provider/hardware and cost approval.
- Speech synthesis, automatic transcription, word-level subtitle alignment, automated fact-checking/research, long-video highlight/reel selection, presentation import, and generated product-video scenes are not implemented.
- The background render worker has not rendered a queued customer project to a workspace asset. It still requires local PostgreSQL worker-role configuration and explicit local worker startup. The local setup script intentionally does not start or reconfigure the running development server.
- Scene text and captions are currently scene-level overlays rather than independently timed subtitle cues. The source-clip audio feature was verified with a generated fixture; uploaded customer clips, music and image-logo overlays have not been tested in a real export, and retry/recovery has not been failure-injected around a completed MP4.
- Only 720×1280 HD portrait at 30 fps was generated and inspected. Full HD has not received an actual-file test; 4K is opt-in and remains unverified. No claim is made that this laptop can handle 4K or 30-minute exports.
- The customer browser walkthrough remains outstanding due the existing local server/browser isolation limitation. Source, API, PostgreSQL, and file-level verification proceeded without repeating the blocked browser attempt.

`REQUIREMENT_CHECKLIST.md` now records each video capability's verified state and remaining evidence separately. The next Video-only milestone is to run a saved workspace render through the isolated worker into the shared asset library, then add real uploaded-clip/music/logo/Full-HD tests. AI and speech provider work remains separately blocked; it must not be substituted with templates or FFmpeg effects.
