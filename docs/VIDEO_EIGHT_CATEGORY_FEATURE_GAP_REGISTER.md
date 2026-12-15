# Eight-Category Feature Gap Register

**Date:** 26 November 2026  
**Audit basis:** Repository code + tests + preserved A40 evidence. Documentation alone is not proof.  
**Active:** 8 categories · **Deferred:** Animation and Cartoons  

Status: NOT STARTED | IN DEVELOPMENT | IMPLEMENTED BUT UNVERIFIED | VERIFIED WORKING | QUALITY VERIFIED | BLOCKED | DEFERRED

---

## Cross-cutting gaps (all active categories)

| ID | Feature | Status | Evidence / gap |
| --- | --- | --- | --- |
| X01 | Shared production engine | IN DEVELOPMENT | `production-engine.ts` — not fully wired to jobs/UI |
| X02 | Category workflow specs | IN DEVELOPMENT | `category-workflows.ts` |
| X03 | Planner | IMPLEMENTED BUT UNVERIFIED | Deterministic; fixtures pass |
| X04 | Capability registry honesty | VERIFIED WORKING | Registry + tests; availability honest |
| X05 | In-app generative jobs | BLOCKED | Needs live worker + approval |
| X06 | Multitrack NLE | IN DEVELOPMENT | Read-model only (`buildMultiTrackTimeline`) |
| X07 | Automated vision | BLOCKED | `automatedVisionAvailable: false` |
| X08 | Consent store for likeness/voice | NOT STARTED | Warnings only |
| X09 | Reference pack CRUD | NOT STARTED | Roles exist; no first-class packs |
| X10 | Category QUALITY VERIFIED | NOT STARTED | No category passed scorecard |
| X11 | Animation | DEFERRED | Preserved; not active |

---

## 1. Movies and Cinematic Films (`cinematic-movie`)

| Area | Status | Gap |
| --- | --- | --- |
| Workflow / planner templates | IMPLEMENTED BUT UNVERIFIED | Multi-scene beats exist |
| Frontend | IN DEVELOPMENT | Shared panel; no cinematic continuity UI |
| Backend / DB | IMPLEMENTED BUT UNVERIFIED | Scenes JSON; no continuity schema |
| AI models | BLOCKED for pro | Wan short clips only; need hosted heroes + multi-scene |
| Real inference | VERIFIED WORKING (standalone T2V) | Not in-app; not multi-scene continuity |
| Audio | BLOCKED | Score/VO gated |
| Editing | IN DEVELOPMENT | Scene ops yes; film-grade NLE no |
| Export | VERIFIED WORKING conventional | Delivery presets partial |
| QA | NOT STARTED | Continuity gates unimplemented |
| Security | VERIFIED WORKING tenant | Standard project ACL |
| Tests needed | E2E multi-scene gen + continuity scorecard | |
| Acceptance | See acceptance matrix §Cinematic | |

## 2. Podcasts and Conversations (`podcasts-conversations`)

| Area | Status | Gap |
| --- | --- | --- |
| Workflow | IMPLEMENTED BUT UNVERIFIED | Speaker beats in planner |
| Frontend | IN DEVELOPMENT | No speaker-profile panel |
| ASR / diarization | BLOCKED | `ASR_PROVIDER_APPROVED`; stubs throw |
| TTS | BLOCKED | Optional |
| Clip assembly | IMPLEMENTED BUT UNVERIFIED | clip-to-video / reels |
| Highlights | IMPLEMENTED BUT UNVERIFIED | Heuristic only; ASR auto blocked |
| Real inference | N/A for core | Core is conventional+ASR |
| Tests needed | Multi-speaker fixture + caption sync | |
| Acceptance | Intelligibility + speaker clarity | |

## 3. Interviews and Presenters (`interviews-presenters`)

| Area | Status | Gap |
| --- | --- | --- |
| Workflow | IMPLEMENTED BUT UNVERIFIED | Presenter beats |
| Avatar / lip-sync | BLOCKED | Presenter registry gated |
| Consent | NOT STARTED | Must block jobs without consent |
| TTS | BLOCKED | |
| Real inference | NOT STARTED in-app | |
| Tests needed | Consent deny + MuseTalk/hosted mock | |

## 4. Product and Project Demonstrations (`product-project-demos`)

| Area | Status | Gap |
| --- | --- | --- |
| Screen ingest | IMPLEMENTED BUT UNVERIFIED | Upload only — correctly no browser automation |
| Step storyboard | IMPLEMENTED BUT UNVERIFIED | |
| Narration | IN DEVELOPMENT | Script→narration helper; TTS gated |
| Product I2V | BLOCKED in-app | Care real-photo I2V offline only |
| Annotations / cursor emphasis | NOT STARTED | Notes only |
| Tests needed | Step→scene mapping + UI readability QA | |

## 5. Marketing and Advertising (`marketing-advertising`)

| Area | Status | Gap |
| --- | --- | --- |
| CTA storyboard | IMPLEMENTED BUT UNVERIFIED | |
| Brand kit | IMPLEMENTED BUT UNVERIFIED | `brand-kit.ts` |
| Multi-variant generation | NOT STARTED | |
| Premium T2V/I2V | BLOCKED | Hosted adapters unapproved |
| Platform exports | IN DEVELOPMENT | delivery-presets |
| Tests needed | Variant matrix + CTA legibility | |

## 6. Documentary and Educational (`documentary-educational`)

| Area | Status | Gap |
| --- | --- | --- |
| Research claims | IMPLEMENTED BUT UNVERIFIED | `researchClaims` JSON |
| Fact-check automation | BLOCKED / NOT STARTED | Must stay manual/honest |
| Chapters | IN DEVELOPMENT | Plan beats; not export chapters |
| Narration | BLOCKED TTS | |
| Tests needed | Unverified claim labeling never “fact” | |

## 7. Social and Creator Videos (`social-creator`)

| Area | Status | Gap |
| --- | --- | --- |
| Vertical presets | IN DEVELOPMENT | |
| Reel packager | IMPLEMENTED BUT UNVERIFIED | |
| Captions | IMPLEMENTED BUT UNVERIFIED | SRT/VTT |
| Hook-first gen | BLOCKED in-app | |
| Tests needed | 9:16 safe-area export probe | |

## 8. Custom Video Production (`custom-production`)

| Area | Status | Gap |
| --- | --- | --- |
| Flexible planner | IMPLEMENTED BUT UNVERIFIED | |
| Validation of unsupported claims | IN DEVELOPMENT | Engine validates some strings |
| Job-level enforcement | NOT STARTED | |
| Tests needed | Reject animation/avatar silent routes | |

---

## Priority remediation order (no-cost first)

1. X01/X02 UI+API wiring (Stage 1)  
2. X09 reference packs scaffolding  
3. Podcasts/Product conventional E2E hardening  
4. X05 in-app Wan (requires spend approval)  
5. Marketing/Cinematic hosted premium  
6. Presenters consent + lip-sync  
7. X06 true NLE  
8. X10 quality verification campaigns  
