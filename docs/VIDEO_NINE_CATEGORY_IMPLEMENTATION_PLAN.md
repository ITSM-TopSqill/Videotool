# Nine Production Categories — Implementation Plan

**Date:** 26 November 2026  
**Phase:** Video-only · **Spend:** lifetime ≤ **$25** (spent ≈ **$0.68**; prepaid ≈ **$9.32**; no top-up; no GPU in Stage 1)  
**Directive:** ONE shared Video Production Engine · nine specialized workflows · honest capability routing · Wan 2.2 TI2V-5B is **one** adapter, not the universal solution.

**Update:** Professional completion now targets **eight active categories**. Animation and cartoons are **DEFERRED** (code preserved). See [VIDEO_EIGHT_CATEGORY_PROFESSIONAL_COMPLETION_ROADMAP.md](./VIDEO_EIGHT_CATEGORY_PROFESSIONAL_COMPLETION_ROADMAP.md).

---

## 1. Gap analysis (inspection findings)

### Already reusable (do not rebuild)

| Area | Location | Notes |
| --- | --- | --- |
| Nine category IDs + subtypes | `features/video-studio/production-categories.ts` | All nine present; status still coarse `in_development` |
| Deterministic planner | `production-planner.ts` + `POST …/production-plan` | Brief/script/storyboard; spend-gated honesty |
| Category scene beats | `production-scene-templates.ts` | Storyboard skeletons per category |
| Media kit / roles / analyze / prompt | `media-roles.ts`, `media-understanding.ts`, `prompt-enhancement.ts` | Vision automated = **false** |
| Quality layers | `quality-recommendations.ts` | Native / intermediate / upscale / export |
| Creation modes (9) | `features/ai-video/modes.ts` | Conventional paths vs gated AI |
| Capability registry | `features/ai-video/capability-registry.ts` | Honest availability |
| Wan owned worker | `adapters/owned-wan-worker.ts` | T2V/I2V first bar; in-app E2E open |
| Jobs / FFmpeg / export / versions | `generation-jobs.ts`, `ffmpeg-renderer.ts`, `process-video-*-job.ts`, Prisma versions | Tenant-scoped |
| Brand kit apply | `brand-kit.ts` | Workspace brand → voice/branding |
| UI journey | `components/dashboard/video-studio.tsx` | Category panel + planner + kit |
| A40 evidence | `.local-media/video-acceptance/wan-a40-*` + care session | T2V+I2V executed; pro quality **not** verified |
| Tests | `video-production-planner`, `video-media-kit`, `video-scene-workflow`, a40-preflight | No-cost fixtures |

### Gaps vs “production-grade category workflows”

| Gap | Severity | Cost to close |
| --- | --- | --- |
| No formal **shared Production Engine** module (routing, validation, status machine) | High | No-cost Stage 1 |
| Category status not tracked as Not started → Quality verified | High | No-cost |
| Category→mode→capability routing is hints only, not enforced on jobs | High | No-cost code; GPU later |
| Character / presenter / voice / product reference stores incomplete | Medium | No-cost schema/JSON Stage 2 |
| Dedicated animation pipeline absent (must not claim Wan = animation) | High / honest | Blocked model+approval |
| Podcast ASR / diarization / multi-cam auto | High | Approval / spend |
| Presenter avatar + lip-sync + consent flows | High | Approval / spend |
| Screen-recording **ingest** exists as upload; no browser automation (correct) | Medium | Polish no-cost |
| Marketing multi-variant + platform export packs | Medium | No-cost templates → GPU for AI ads |
| Documentary claim tracking exists (`researchClaims`); no automated fact-check | Medium | Honesty + manual |
| Social platform presets partial (`delivery-presets`, reel packager) | Medium | No-cost expand |
| Custom workflow **validation** of unsupported reqs soft | Medium | Stage 1 |
| DB lacks first-class `productionCategoryId` (uses `videoType` / plan) | Low | Stage 2 optional column |
| Live in-app Wan job E2E | High | Remaining $25 / approval |
| Quality verified per category | High | Requires inspected outputs |

### Per-category status (honest baseline)

| # | Category ID | Workflow status | Generative AI | Conventional assembly |
| ---: | --- | --- | --- | --- |
| 1 | `cinematic-movie` | In development | Wan T2V/I2V gated; multi-scene continuity planning only | Partial (timeline/FFmpeg) |
| 2 | `animation-cartoons` | In development | **Blocked** dedicated animation | Planner templates only |
| 3 | `podcasts-conversations` | In development | ASR/TTS gated | Clip assembly + reels |
| 4 | `interviews-presenters` | In development | Avatar/lip-sync gated | Script→scenes |
| 5 | `product-project-demos` | In development | Product I2V gated | Screen/product still assembly |
| 6 | `marketing-advertising` | In development | Ad T2V/I2V gated | CTA storyboard + brand |
| 7 | `documentary-educational` | In development | Research AI gated | Claims UI + chapters planning |
| 8 | `social-creator` | In development | Highlights ASR gated | Vertical presets + reel packager |
| 9 | `custom-production` | In development | Planner-driven | Flexible conventional |

**None** are Verified Working or Quality Verified for full category workflows as of this plan.

---

## 2. Category → video-mode mapping

Primary modes from `VIDEO_CREATION_MODES`; secondary = optional.

| Category | Primary modes | Secondary | Notes |
| --- | --- | --- | --- |
| cinematic-movie | text-to-video, image-to-video | clip-to-video, video-to-video | Multi-scene; V2V style gated |
| animation-cartoons | image-sequence-to-video, image-to-video | text-to-video | **Not** equal to dedicated animation |
| podcasts-conversations | clip-to-video, long-video-repurposing | video-enhancement | Audio ingest first |
| interviews-presenters | presentation-to-video, clip-to-video | text-to-video, image-to-video | Avatar path separate capability |
| product-project-demos | clip-to-video, product-image-marketing-video | presentation-to-video, image-sequence-to-video | Upload screen captures only — **no** invented browser automation |
| marketing-advertising | product-image-marketing-video, text-to-video, image-to-video | long-video-repurposing | Variants + platform AR |
| documentary-educational | text-to-video, clip-to-video, presentation-to-video | image-sequence-to-video | Claims never auto-labeled “researched fact” |
| social-creator | long-video-repurposing, text-to-video, image-to-video, clip-to-video | — | 9:16 first |
| custom-production | user-selected subset of modes | — | Engine **rejects** unsupported capability claims |

---

## 3. AI model / provider capability matrix (routing truth)

| Task | Provider / adapter | Verified? | Categories that may route | Hard limits / honesty |
| --- | --- | --- | --- | --- |
| T2V | Wan 2.2 TI2V-5B owned worker / gated cloud | Pod execution yes; in-app E2E no; quality no | 1,5,6,7,8,9 (clips) | ≤~5s first bar; SDPA path; A40 ref |
| I2V | Same Wan | Care session real-photo I2V hashed; quality no | 1,5,6,8,9 | Prompt must match still |
| V2V generative | fal / Runway | Not verified | 1,8,9 | not_configured / unapproved |
| Animation dedicated | None | Not started | 2 | Do not substitute Wan photoreal |
| Character lock | Planning + future IP-Adapter-class | Not verified | 1,2,6 | Planner characters only |
| TTS | Azure/Indic/Piper gated | Not live | 3,4,5,6,7 | SPEECH_PROVIDER_APPROVED |
| ASR | Whisper path gated | Not live | 3,7,8 | ASR_PROVIDER_APPROVED |
| Lip-sync / avatar | MuseTalk / Runway gated | Not verified | 4 | Consent required |
| Vision analyze | None | Stub honest | All | `automatedVisionAvailable: false` |
| FFmpeg assembly | Local renderer | Conventional verified where FFmpeg present | All | Never labeled AI |
| Highlight heuristic | Transcript keywords | Partial | 3,8 | Not ASR |

**Rule:** Jobs route only to adapters whose registry `availability` is `available` **and** whose domain is listed for that category workflow. Otherwise conventional path or explicit blocked error.

---

## 4. Shared Video Production Engine architecture

```
User brief / category select
        │
        ▼
┌───────────────────────────────┐
│  Production Engine (shared)   │
│  - load CategoryWorkflowSpec  │
│  - validate inputs & custom   │
│  - plan (existing planner)    │
│  - resolveCapabilityRoute()   │
│  - persist plan → project     │
│  - enqueue jobs / render      │
│  - track CategoryStatus       │
└───────────────┬───────────────┘
                │
    ┌───────────┼───────────┐
    ▼           ▼           ▼
 Media kit   Capability   Workers
 / refs      registry     (Wan/FFmpeg/TTS…)
```

**CategoryWorkflowSpec** (Stage 1 code): brief fields, script rules, storyboard structure, scene types, visual/audio reqs, allowed modes, required capability domains, editing steps, export presets, acceptance criteria, `implementationStatus`.

**Shared references (Stage 2+):** character sheets, presenter profiles, voice profiles, brand kit (exists), product refs — stored as workspace assets + JSON refs on project, not nine separate apps.

**Persistence:** Stage 1 uses existing `VideoProject` + `presenterSettings.productionKit` + plan apply → `videoType`/`brief`/`script`/`scenes`. Stage 2 may add `production_category_id` column if needed.

---

## 5. Database / API / UI changes

### Database
| Change | Stage | Notes |
| --- | --- | --- |
| Optional `productionCategoryId` on `video_projects` | 2 | Until then map via `videoType` / applied plan |
| Reference profile tables or JSON packs | 2–3 | Characters, speakers, presenters, products |
| Job metadata: `categoryId`, `capabilityDomain` | 2 | Routing audit |

### API
| Endpoint | Change |
| --- | --- |
| `GET …/video-ai/status` | Expose engine + category workflow statuses |
| `POST …/production-plan` | Use engine validation + workflow specs |
| Generation / render jobs | Reject incompatible capability claims |
| New (later): reference CRUD | Characters / speakers / products |

### UI
| Surface | Change |
| --- | --- |
| Category panel | Show honest status + required inputs checklist |
| Planner | Surface blocked capabilities explicitly |
| Per-category panels | Progressive: podcast speakers, marketing CTA, documentary claims, etc. |
| Do **not** fork nine studios | One `video-studio.tsx` + workflow-driven sections |

---

## 6. Implementation stages & dependencies

| Stage | Scope | GPU? | Depends on |
| ---: | --- | --- | --- |
| **1** | Engine module + CategoryWorkflowSpec + status enum + routing helpers + tests + docs | **No** | None |
| **2** | Wire engine into planner/service/UI status; custom validation UX; reference JSON packs | No | Stage 1 |
| **3** | Conventional path completion per category (fixtures + FFmpeg where available) | No | Stage 2 |
| **4** | Category-specific UI panels (speakers, CTA variants, claims, platform presets) | No | Stage 2 |
| **5** | Owned-worker in-app T2V/I2V for cinematic/marketing/social **clips only** | **Yes — within $25** | Approval + approval flags |
| **6** | Speech/ASR when approved (podcast/interview/demo narration) | Maybe API | External approval |
| **7** | Animation / avatar / lip-sync only after dedicated adapters exist | Likely | Models + approval |
| **8** | Quality verification scorecards per category with inspected outputs | Yes for AI | Stage 5+ |

**Stage 1 begins immediately after this document** (no Pod provision).

---

## 7. Cost & GPU validation plan (within $25)

| Item | USD |
| --- | ---: |
| Lifetime cap | 25.00 |
| Spent (pilot + care) | ≈ 0.68 |
| Remaining auth | ≈ 24.32 |
| Prepaid balance | ≈ 9.32 |
| Soft floor keep | ≥ 1.00 on prepaid |

**Rules**
1. Stages 1–4: **$0 GPU**. Prefer code + fixtures.
2. Stage 5: only with explicit go; prefer A40 Secure @ live catalog; soft session ≤ ~$1.20 unless re-authorized; terminate after evidence; no network volume if avoidable; **no L40 auto-fallback**.
3. Do not burn budget proving animation/avatar with Wan alone.
4. Quality Verified runs are separate, short, evidence-first.
5. If prepaid insufficient → no-cost work + funding request (`VIDEO_MODULE_FUNDING_REQUIREMENT.md`).

---

## 8. Acceptance tests (all nine categories)

Status labels: **Not started** · **In development** · **Implemented but unverified** · **Verified working** · **Quality verified** · **Blocked by external provider/approval**.

### Shared engine tests (Stage 1+)
- [ ] All nine workflows registered with required fields
- [ ] Custom workflow rejects unsupported capability claims
- [ ] Router never selects Wan for domains marked animation/avatar/lip-sync
- [ ] Planner fixtures still pass for all nine categories
- [ ] `/video-ai/status` lists category statuses honestly

### Per category (Verified Working = exercised supported path)

| Category | Conventional Verified Working | AI Verified Working | Quality verified |
| --- | --- | --- | --- |
| 1 Cinematic | Multi-scene plan → FFmpeg assemble | Wan T2V/I2V scene job in-app | Scorecard vs cinematic criteria |
| 2 Animation | Plan + image-sequence assembly | Dedicated animation adapter only | Character continuity inspected |
| 3 Podcasts | Multi-clip + captions manual | ASR+TTS when approved | Speaker clarity inspected |
| 4 Interviews | Script→scenes + consent flags | Avatar/lip-sync when approved | Likeness/consent audit |
| 5 Product demos | Uploaded screen steps + narration cards | Product I2V optional | UI readability inspected |
| 6 Marketing | CTA storyboard + brand + variants | Short ad T2V/I2V | Hook/CTA criteria |
| 7 Documentary | Claims linked; unverified labeled | Optional T2V B-roll | No false “fact” labeling |
| 8 Social | Vertical export + reel pack | Short T2V/I2V / highlights | Platform framing |
| 9 Custom | Validated flexible plan | Only routed compatible engines | Per declared outputs |

Detailed checklists live in code: `CategoryWorkflowSpec.acceptanceCriteria` (Stage 1).

---

## Stage 1 deliverables (this increment)

1. This plan document.  
2. `features/video-studio/category-workflows.ts` — nine workflow specs.  
3. `features/video-studio/production-engine.ts` — shared engine helpers.  
4. Wire into planner catalog + capability registry summary.  
5. `tests/video-production-engine.test.ts`.  
6. Tracker updates: REQUIREMENT_CHECKLIST, ROADMAP, DEVELOPMENT_REPORT, VIDEO_BLOCKER_REGISTER, VIDEO_WORKFLOW_GAP_INVENTORY, VIDEO_CAPABILITY_MATRIX (I2V care note).

## Doc reconciliation (post-inspection)

Findings from codebase/docs audit (follow-up applied):

| Issue | Resolution |
| --- | --- |
| Spend docs disagreed ($0.34 vs $0.68) | Ledger is SoT; funding + completion status aligned to ≈$0.68 / ≈$9.32 |
| “Pod not created” stale after care session | Completion status now records terminated care Pod + evidence |
| Care T2V same mtime/hash as pilot | Expected: bit-identical copy documented in `wan-a40-care-SUCCESS.json` |
| “Eight modes” wording in feature spec / roadmap | Corrected to **nine** |
| Older ROADMAP/L40/AI-engines passages | Historical; video-only + A40 reference policy wins going forward |
