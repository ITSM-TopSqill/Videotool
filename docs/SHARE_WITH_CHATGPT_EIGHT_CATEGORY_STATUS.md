# Universal AI Studio — Eight-Category Video Professional Completion
## Shareable status briefing (for ChatGPT / external reviewers)

**Project:** Universal AI Studio — Video Studio only (other studios on hold)  
**Date:** 26 November 2026  
**Repo:** local `universal-ai-studio`  
**Purpose of this file:** Self-contained handoff so another assistant can continue without the full chat history.

---

## 1. Mission

Build **one shared Video Production Engine** with specialized workflows for **eight active production categories**, reaching **professional, commercially usable** quality:

1. Movies and Cinematic Films  
2. Podcasts and Conversations  
3. Interviews and Presenters  
4. Product and Project Demonstrations  
5. Marketing and Advertising  
6. Documentary and Educational  
7. Social and Creator Videos  
8. Custom Video Production  

**Animation and Cartoons are DEFERRED** (code and docs preserved; not deleted; not in active acceptance targets).

Success means a customer can: create a project → add references → generate with **real** AI (where claimed) → edit → QA → export a professional finished video.  
UI/planner/mocks alone do **not** count as complete.

---

## 2. Hard constraints

- **Video-only phase** — do not expand other studios.  
- **Do not delete** working functionality.  
- **Do not fabricate** AI results, progress, or quality claims.  
- **Wan 2.2 TI2V-5B** is **one** model adapter — not the universal solution for ASR, TTS, animation, avatar, or lip-sync.  
- **Lifetime GPU spend authorization historically capped at $25** (spent ≈ **$0.68**; prepaid ≈ **$9.32**). No auto top-up. Insufficient for full professional multi-category completion. New spend needs **fresh explicit approval**.  
- Prefer **A40** as reference GPU; **L40 is not mandatory**; no L40 auto-fallback.  
- Status labels: NOT STARTED · IN DEVELOPMENT · IMPLEMENTED BUT UNVERIFIED · VERIFIED WORKING · QUALITY VERIFIED · BLOCKED · DEFERRED.

---

## 3. What is actually verified today (evidence-based)

| Capability | Status | Evidence / note |
| --- | --- | --- |
| Org/workspace tenant isolation | Verified (tests) | PostgreSQL RLS / scoped APIs |
| Video projects, scenes JSON, versions | Verified (code + PG tests) | Prisma `VideoProject` etc. |
| Deterministic production planner | Implemented unverified | Brief/script/storyboard; no paid LLM required |
| Nine category catalog; 8 active + animation deferred | Implemented but unverified | `production-categories.ts`, `category-workflows.ts` |
| Shared production engine Stage 1–2 | Implemented but unverified | Persistence, panels, reference packs, job routing rejects |
| Media kit / roles / ownership checks | Implemented unverified | Stored in `presenterSettings.productionKit` |
| Media “understanding” | Honest stub | `automatedVisionAvailable: false` |
| Conventional FFmpeg render/export | Verified where FFmpeg available | Not AI generation |
| Scene split/merge/fit, captions SRT/VTT | Implemented unverified | |
| Multi-track timeline | Implemented but unverified | Mute/volume/overlay/trim/split/ripple persist; FFmpeg honors mixer; not Premiere-class |
| Wan 2.2 TI2V-5B T2V + I2V | Verified **execution** on RunPod A40 | Standalone Pod; hashed MP4s under `.local-media/video-acceptance/` |
| In-app Wan E2E (Studio → worker → library) | **Blocked (stock)** | Stages 3–5 **user-approved**; A40 Secure **Out**; no Pod |
| Professional visual quality | **Not verified** | Scorecard **code** landed; no live sample Quality Verified |
| fal / Runway adapters | Coded, gated, mock-tested | No live pro validation |
| TTS / ASR / diarization / avatar / lip-sync | Fixture adapters + gates | Live providers still need host/keys; consent required |
| Animation professional pipeline | **DEFERRED** | |

**None of the eight active categories are QUALITY VERIFIED.**

---

## 4. Key architecture (do not reinvent)

- **One** Video Studio UI: `components/dashboard/video-studio.tsx`  
- Categories: `features/video-studio/production-categories.ts`  
- Workflows: `features/video-studio/category-workflows.ts`  
- Engine: `features/video-studio/production-engine.ts`  
- Planner: `features/video-studio/production-planner.ts`  
- Capability registry: `features/ai-video/capability-registry.ts`  
- Modes: `features/ai-video/modes.ts` (9 creation modes)  
- Owned Wan worker: `features/ai-video/adapters/owned-wan-worker.ts` + `infra/gpu/wan22-ti2v-a5000/`  
- Jobs: generation + render workers, usage ledger  
- Approval gates: `VIDEO_AI_PROVIDER_APPROVED`, `SPEECH_PROVIDER_APPROVED`, `ASR_PROVIDER_APPROVED`, `PRESENTER_PROVIDER_APPROVED`

---

## 5. A40 / spend evidence (historical)

- Prior pilot Pod + careful session Pod `72hxu8p6mvsfv6` — both **terminated**; pods=0, volumes=0.  
- Lifetime spent ≈ **$0.68** of $25.  
- Care T2V bit-identical to pilot T2V (same seed); care I2V = real-photo run.  
- Ledger: `docs/VIDEO_SPEND_LEDGER.md`  
- Evidence JSON: `wan-a40-pilot-SUCCESS.json`, `wan-a40-care-SUCCESS.json`

---

## 6. Gap summary by category (active eight)

| Category | Strongest existing piece | Biggest gap to professional |
| --- | --- | --- |
| Cinematic | Planner multi-scene beats; Wan short T2V | Continuity, longer/hero clips, in-app gen, NLE |
| Podcasts | Clip assembly, reel packager | ASR + diarization + speaker UI |
| Presenters | Script→scenes helpers | TTS, lip-sync/avatar, **consent** |
| Product demos | Upload screen steps, storyboard | Narration TTS, annotations, optional I2V in-app |
| Marketing | CTA beats, brand kit | Premium hosted T2V/I2V, variants |
| Documentary | `researchClaims` JSON | Honest labeling; VO; chapters |
| Social | Vertical presets, captions export | Live short-form gen + ASR highlights |
| Custom | Job-level validation + panel | Live generative still gated |

Animation: **DEFERRED** — do not prioritize; do not claim Wan photoreal = animation.

**Stage 2 (no-cost) landed:** category id + panel settings + reference packs persist/restore; generation jobs enforce category capability routing; planner consumes packs/panel fields.  
**Consistency scaffolding (no-cost):** textual character/product/brand locks in prompt enhance + job prompts (`consistency.ts`) — not face-lock/IP-Adapter.  
**Stages 3–5 approved (26 Nov):** product fixtures + NLE/QA scorecards shipped; **live Wan blocked on A40 Secure stock Out** (balance ≈ $9.31; lifetime spent ≈ $0.68 / $25).  
**No-cost NLE/QA/acceptance (same day):** timeline settings → render; export ffprobe scorecards (technical only); eight-category scaffold acceptance tests; provider contracts. **No category QUALITY VERIFIED.**

---

## 7. Professional AI stack direction (money aside)

- **Owned short clips:** Wan 2.2 TI2V-5B (Apache-2.0; ≥24GB VRAM w/ offload; ~720p ~5s).  
- **Premium hero ads/cinematic:** Runway Gen-4/Turbo and/or Kling via fal (API $/sec).  
- **Podcasts/social captions:** faster-whisper + pyannote diarization.  
- **VO:** ElevenLabs or Azure (pro); Piper/Kokoro (budget).  
- **Presenters:** MuseTalk (owned lip-sync) or hosted avatar — **consent required**.  
- **Upscale ≠ native 4K.**  
- Full eight-category professional programme is **not** fundable on remaining $25 alone (planning midpoints without animation were ~$79k setup / ~$19.5k monthly ops class — order-of-magnitude, not a quote).

---

## 8. Implementation roadmap (dependency-aware)

1. Category↔app integration (active eight + deferred badge) — **no GPU**  
2. Reference packs + job-routing enforcement — **no GPU**  
3. Genuine in-app video generation (Wan E2E; optional hosted) — **needs approval/spend**  
4. ASR / TTS / audio — **needs approval**  
5. Presenter / avatar / lip-sync + consent — **needs approval**  
6. Product/brand/subject consistency  
7. True multi-track professional editor (beyond read-model)  
8. Automated + human QA pipeline  
9. Eight category E2E evidence packs  
10. Production hardening / commercial acceptance  

**Completed no-cost:** Stages 1–2 (engine + category↔project routing/packs).  
**Recommended next build:** no-cost Stage 6/7 scaffolding (consistency helpers + editor hardening) **or** approved Stage 3 in-app Wan E2E if spend is authorized.  
**Do not** start paid Stages 3–5 without explicit approval.

Rough effort: Stages 1–2 ≈ 15–25 eng-days; full professional programme ≈ 90–160 eng-days + external GPU/API/legal.

---

## 9. Canonical docs to read in-repo

| Doc | Content |
| --- | --- |
| `docs/VIDEO_EIGHT_CATEGORY_PROFESSIONAL_COMPLETION_ROADMAP.md` | Master roadmap |
| `docs/VIDEO_EIGHT_CATEGORY_FEATURE_GAP_REGISTER.md` | Feature-level gaps |
| `docs/VIDEO_EIGHT_CATEGORY_ACCEPTANCE_MATRIX.md` | Verified vs Quality Verified |
| `docs/VIDEO_PROFESSIONAL_EDITOR_COMPLETION_PLAN.md` | NLE gaps |
| `docs/VIDEO_AI_INTEGRATION_COMPLETION_PLAN.md` | Model/integration plan |
| `docs/VIDEO_PROFESSIONAL_QA_IMPLEMENTATION_PLAN.md` | QA layers |
| `docs/VIDEO_PRODUCTION_READINESS_AUDIT.md` | SaaS/security readiness |
| `docs/VIDEO_PROFESSIONAL_QUALITY_COST_INVESTIGATION.md` | Cost research |
| `docs/VIDEO_AI_QUALITY_ACCEPTANCE.md` | Q-* quality gates |
| `docs/VIDEO_BLOCKER_REGISTER.md` | Blockers B01–B21 |
| `docs/VIDEO_SPEND_LEDGER.md` | Spend SoT |
| `REQUIREMENT_CHECKLIST.md` / `ROADMAP.md` / `DEVELOPMENT_REPORT.md` | Trackers |

---

## 10. Honesty rules for any continuing agent

1. Never mark a category complete because the planner or UI exists.  
2. Never call conventional FFmpeg “AI generation.”  
3. Never substitute Wan for animation/ASR/TTS/lip-sync.  
4. Never provision GPU or call paid APIs without explicit user approval and budget.  
5. Preserve animation code; keep status **DEFERRED**.  
6. Prefer updating the docs above over inventing parallel plans.  
7. Distinguish: model ran → valid MP4 → visually OK → **professional quality verified**.

---

## 11. One-paragraph status for executives

Universal AI Studio’s Video Studio has a solid multi-tenant conventional production shell (projects, media kit, planner, FFmpeg export) and a gated AI adapter architecture. Genuine Wan text-to-video and image-to-video ran successfully on rented A40 hardware under a small spend cap, but professional quality is not verified, in-app generative E2E is not live, the timeline is not a full NLE, and speech/avatar stacks are blocked. Animation is deferred. Completing eight professional categories requires a staged roadmap (integration → routing → real video AI → speech → presenters → consistency → editor → QA → E2E → hardening) and funding well beyond the historical $25 pilot authorization.

---

*End of shareable briefing.*
