# Eight-Category Professional-Grade Completion Roadmap

**Date:** 26 November 2026  
**Mission:** Bring **eight** active Video Studio production categories to professional, commercially usable quality.  
**Deferred:** Animation and Cartoons (`animation-cartoons`) — **DEFERRED**; code/docs preserved, not deleted.  
**This document:** Audit + dependency-aware implementation plan. **No GPU spend, purchases, or paid APIs in this pass.**

Companion docs:
- [VIDEO_EIGHT_CATEGORY_FEATURE_GAP_REGISTER.md](./VIDEO_EIGHT_CATEGORY_FEATURE_GAP_REGISTER.md)
- [VIDEO_EIGHT_CATEGORY_ACCEPTANCE_MATRIX.md](./VIDEO_EIGHT_CATEGORY_ACCEPTANCE_MATRIX.md)
- [VIDEO_PROFESSIONAL_EDITOR_COMPLETION_PLAN.md](./VIDEO_PROFESSIONAL_EDITOR_COMPLETION_PLAN.md)
- [VIDEO_AI_INTEGRATION_COMPLETION_PLAN.md](./VIDEO_AI_INTEGRATION_COMPLETION_PLAN.md)
- [VIDEO_PROFESSIONAL_QA_IMPLEMENTATION_PLAN.md](./VIDEO_PROFESSIONAL_QA_IMPLEMENTATION_PLAN.md)
- [VIDEO_PRODUCTION_READINESS_AUDIT.md](./VIDEO_PRODUCTION_READINESS_AUDIT.md)
- [VIDEO_PROFESSIONAL_QUALITY_COST_INVESTIGATION.md](./VIDEO_PROFESSIONAL_QUALITY_COST_INVESTIGATION.md)

Status vocabulary: **NOT STARTED** · **IN DEVELOPMENT** · **IMPLEMENTED BUT UNVERIFIED** · **VERIFIED WORKING** · **QUALITY VERIFIED** · **BLOCKED** · **DEFERRED**

---

## 1. Current verified product capabilities (evidence-based)

| Capability | Status | Evidence |
| --- | --- | --- |
| Nine category catalog + eight active | IN DEVELOPMENT | `production-categories.ts` (animation `deferred`) |
| Deterministic planner → brief/script/storyboard | IMPLEMENTED BUT UNVERIFIED | `production-planner.ts` + fixtures; not live AI |
| Shared production engine Stage 1 | IN DEVELOPMENT | `production-engine.ts`, `category-workflows.ts` |
| Media kit / roles / ownership checks | IMPLEMENTED BUT UNVERIFIED | `media-roles.ts`, save guards |
| Honest media understanding | IMPLEMENTED BUT UNVERIFIED | `automatedVisionAvailable: false` |
| Conventional FFmpeg export / render jobs | VERIFIED WORKING (env-dependent) | `ffmpeg-renderer.ts`, worker; local FFmpeg may be missing |
| Scene split/merge/fit/timeline read-model | IMPLEMENTED BUT UNVERIFIED | `editing.ts`, `scenes.ts` |
| Project versions / usage ledger | VERIFIED WORKING (code+PG tests) | Prisma + tenant tests |
| Wan T2V/I2V standalone Pod inference | VERIFIED WORKING (execution) | `wan-a40-*`, care I2V; **not** QUALITY VERIFIED; **not** in-app E2E |
| fal/Runway adapters | IMPLEMENTED BUT UNVERIFIED | Mock/unit only; gated by `VIDEO_AI_PROVIDER_APPROVED` |
| TTS / ASR / presenter | BLOCKED | Approval gates; ASR transcribe stubs throw |
| Full multitrack NLE | BLOCKED / accepted limitation | Multi-track is **read-model**, not full lane editor |
| Animation professional path | DEFERRED | Templates retained |

**None of the eight active categories are QUALITY VERIFIED.**

---

## 2. Active categories (priority order for completion)

1. Product and Project Demonstrations — highest conventional leverage  
2. Podcasts and Conversations — audio-first  
3. Social and Creator Videos — format + captions  
4. Documentary and Educational — claims honesty  
5. Marketing and Advertising — needs premium generative  
6. Interviews and Presenters — TTS + lip-sync  
7. Movies and Cinematic Films — multi-scene continuity + premium clips  
8. Custom Video Production — validates engine generality  

---

## 3. Dependency-aware stages

### Stage 1 — Category-to-application integration  
**Scope:** Active-eight dashboards; DEFERRED badge for animation; wire workflow specs into UI/status APIs; category-required inputs checklist.  
**Prereqs:** Stage 1 engine (done).  
**Affects:** `video-studio.tsx`, `/video-ai/status`, `production-categories`, planner catalog.  
**DB:** None required.  
**AI:** None.  
**Tests:** Active count = 8; deferred animation.  
**Acceptance:** UI shows eight active + deferred animation; status API lists `activeCategories`.  
**Effort:** 3–5 eng-days.  
**Blockers:** None (no-cost).

### Stage 2 — Reference packs + job-routing enforcement  
**Scope:** Character/speaker/presenter/product/brand reference JSON packs; enqueue rejects incompatible domains; custom validation on jobs.  
**Prereqs:** Stage 1.  
**Affects:** `service.ts`, `generation-jobs.ts`, media roles, optional Prisma JSON fields.  
**DB:** Optional `production_category_id`; reference pack JSON on project.  
**Effort:** 5–8 eng-days.  
**Blockers:** None for scaffolding.

### Stage 3 — Genuine professional video generation  
**Scope:** In-app owned Wan E2E; optional Runway/fal for hero shots; ≥5s acceptance clips; scene regen.  
**Prereqs:** Stage 2; **funding + approval** for GPU/API.  
**Affects:** owned-wan worker, generation worker, adapters.  
**Effort:** 10–20 eng-days + GPU hours.  
**Blockers:** Worker host, `VIDEO_AI_PROVIDER_APPROVED`, prepaid.

### Stage 4 — ASR, TTS, audio  
**Scope:** Production Whisper/faster-whisper + diarization; approved TTS; caption pipeline; cleanup hooks.  
**Prereqs:** Approvals `ASR_`/`SPEECH_PROVIDER_APPROVED`.  
**Effort:** 8–15 eng-days.  
**Blockers:** Provider/legal/GPU for ASR.

### Stage 5 — Presenter / avatar / lip-sync  
**Scope:** MuseTalk or hosted lipsync; consent flags; separate capability domains.  
**Prereqs:** Stage 4 TTS.  
**Effort:** 10–18 eng-days.  
**Blockers:** Consent UX, model license review.

### Stage 6 — Product / brand / subject consistency  
**Scope:** Reference-guided I2V; brand kit enforcement; continuity checklist automation.  
**Prereqs:** Stage 3.  
**Effort:** 8–12 eng-days.

### Stage 7 — Professional multi-track editor  
**Scope:** See editor plan — beyond read-model.  
**Prereqs:** Stages 1–2. Can parallelize early.  
**Effort:** 20–40 eng-days (largest software chunk).

### Stage 8 — Automated QA  
**Scope:** ffprobe gates, flicker/motion heuristics, scorecard workflow, human review queue.  
**Prereqs:** Real outputs from Stage 3+.  
**Effort:** 8–14 eng-days.

### Stage 9 — Eight category E2E workflows  
**Scope:** Each category golden path exercised end-to-end with evidence packs.  
**Prereqs:** Stages 3–8 as needed per category.  
**Effort:** 15–25 eng-days + inference cost.

### Stage 10 — Production hardening / commercial acceptance  
**Scope:** Monitoring, cost caps, incident runbooks, legal sign-off, load tests.  
**Prereqs:** Stage 9 for target categories.  
**Effort:** 10–20 eng-days.

**Reorder note:** Stage 7 editor can start after Stage 1 in parallel. Stage 3 must not claim success without live evidence. Podcasts/Product can reach VERIFIED WORKING earlier than Cinematic/Marketing.

---

## 4. Engineering effort (rough)

| Band | Days | Content |
| --- | ---: | --- |
| No-cost software (Stages 1–2 + editor start) | 15–25 | Integration, routing, UX |
| Full eight-category professional (Stages 3–10) | 90–160 | + AI + NLE + QA + hardening |
| External deps | Variable | GPU, API float, legal |

---

## 5. External dependencies

- RunPod (or equivalent) owned Wan host  
- Optional Runway / fal / Kling credits  
- TTS vendor (ElevenLabs/Azure) or owned Piper  
- ASR GPU or API  
- Music licensing vendor  
- Legal review of licenses/ToS  

---

## 6. Recommended first implementation stage

**Start Stage 1 (no spend):** finish eight-category application integration + DEFERRED animation surfacing + acceptance matrix wiring in `/video-ai/status`.

Do **not** begin Stages 3–5 without explicit budget approval beyond existing constraints.

---

## 7. Spending rules (unchanged)

No purchases/subscriptions/GPU/paid APIs during this audit. Existing lifetime ≤$25 authorization unchanged; insufficient for professional multi-category completion.
