# Video Module completion status (honest)

**Updated:** 2026-11-26  
**Lifetime spend auth:** ≤ $25 (spent **~$0.68**, remaining auth **~$24.32**)  
**Prepaid:** **~$9.32** — no auto top-up  

## Verdict

The Video Module is **not complete** as a full generative product.  
What is complete: **workflow scaffolding, conventional assembly paths, honesty gates, media kit, planner, spend guard, category/mode catalogs, and Stage 1 shared Production Engine**.  
What remains gated: **in-app Wan E2E, speech/avatar/animation stacks, professional quality across all nine categories.**  
Careful A40 T2V+I2V pod evidence exists; **does not** mark categories Verified Working.

Plan: `docs/VIDEO_NINE_CATEGORY_IMPLEMENTATION_PLAN.md`.

## Nine production categories

| Category | Engine workflow status | Planner/UI | Live AI quality |
| --- | --- | --- | --- |
| Cinematic / movie | In development | Yes | Not verified |
| Animation / cartoons | In development | Yes + style-ref | No animation model |
| Podcasts | In development | Yes | No ASR |
| Interviews / presenters | In development | Yes + script→narration | No avatar/TTS |
| Product demos | In development | Yes | Conventional stills only |
| Marketing / ads | In development | Yes | Not verified |
| Documentary / education | In development | Yes | Manual research only |
| Social / creator | In development | Yes | Heuristic highlights only |
| Custom | In development | Yes + validation | Depends on mode |

## Nine video modes

| Mode | Conventional | Generative AI |
| --- | --- | --- |
| Text-to-Video | Yes (text cards) | Owned Wan gated / not live E2E |
| Image-to-Video | Yes (stills) | Owned Wan gated |
| Video-to-Video | Yes (reframe) | Generative restyle not configured |
| Clip-to-Video | Yes | Optional AI blocked |
| Enhancement | Yes (FFmpeg) | Neural upscale blocked |
| Long → Shorts | Yes (manual/heuristic) | ASR auto blocked |
| Presentation-to-Video | Yes (PPTX stills) | AI narration blocked |
| Image sequence | Yes | Inter-frame AI blocked |
| Product marketing | Yes | Product animation blocked |

## Paid A40 session gate (current)

- Prepaid ≈ **$9.32**; lifetime spent ≈ **$0.68** of $25 — see `docs/VIDEO_SPEND_LEDGER.md`
- Careful A40 session completed: Pod `72hxu8p6mvsfv6` **terminated**; pods=0; volumes=0; evidence `wan-a40-care-*`
- Care T2V is **bit-identical** to prior pilot T2V (same seed/settings); care I2V is a **new** real-photo run
- Further GPU only with fresh supervised approval inside remaining auth; prefer A40; no L40 auto-fallback
- See `docs/VIDEO_MODULE_FUNDING_REQUIREMENT.md` for what still exceeds prepaid / $25

## No-cost shipped in this authorization pass

- `$25` lifetime spend guard + tests
- Spend ledger + funding requirement
- Scene regen request UX + scene-index prompt encoding + duration clamp
- Script → narration apply
- Style-reference media role
- Engine registry surfaced in Video Studio
- Export expected-pixel QA finding
- Prompt version source badges
