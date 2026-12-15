# Nine-Category Professional Video Quality — AI Model & Cost Investigation

**Date:** 26 November 2026  
**Type:** Research / technical evaluation / budgeting only  
**Spend:** **None this pass.** No GPU provision, no weight downloads, no paid API calls, no subscriptions.  
**Existing auth:** Lifetime ≤ **$25** (spent ≈ **$0.68**; prepaid ≈ **$9.32**). Insufficient for professional multi-category quality.  
**Related:** `VIDEO_AI_QUALITY_ACCEPTANCE.md`, `VIDEO_AI_CAPABILITY_CANDIDATES.md`, `VIDEO_NINE_CATEGORY_IMPLEMENTATION_PLAN.md`, `VIDEO_MODULE_FUNDING_REQUIREMENT.md`.

### Honesty preamble

1. **Technical resolution ≠ visual quality.** Exporting 4K or upscaling does not create native cinematic 4K generation.
2. **One model cannot serve all nine categories.** Wan 2.2 TI2V-5B is a strong owned T2V/I2V clip engine — not animation, not podcast ASR, not lip-sync, not full feature film.
3. **Prices below are planning estimates** from public docs (Runway Dev, fal.ai, ElevenLabs, RunPod catalog, HF model cards) as of investigation date. Re-verify before any purchase.
4. **License of code ≠ license of weights ≠ ToS of hosted API.** SaaS redistribution of customer outputs needs legal review per provider.
5. **“Commercially usable”** here means: suitable for typical marketing/social/training use after human QC — not automatic broadcast-master or theatrical DI quality.

---

## 1. Professional quality definition (shared + per category)

### Shared measurable gates (all categories)

Reuse Q-* from `VIDEO_AI_QUALITY_ACCEPTANCE.md`: Q-SUB, Q-MOT, Q-CAM, Q-TMP, Q-LIT, Q-STILL, Q-DUR, Q-TECH, Q-I2V, Q-META.

| Axis | Pass (professional bar) | Fail examples |
| --- | --- | --- |
| Visual realism / aesthetics | Matches brief style; no plastic smear on faces/products when photoreal requested | Plastic skin, illegible UI, random morphs |
| Motion consistency | Continuous motion ≥80% of clip; intentional holds only | Near-still masquerading as video |
| Temporal stability | No flicker / identity collapse / scene jump within a shot | Face melts, product logo warps |
| Character / product consistency | Identity holds across cuts with refs | New face each scene |
| Scene continuity | Wardrobe/lighting/location coherent across planned scenes | Random environment reset |
| Camera | Motivated moves matching brief | Warp / jitter / unmotivated shake |
| Lighting / composition | Readable subject; title-safe for overlays | Muddy exposure; cropped faces |
| Audio | Intelligible speech; no clipping; sync ±40 ms when lip-sync claimed | Muffled VO; desync |
| Lip-sync | Viseme alignment acceptable under slow scrub | Rubber mouth / lag |
| Subtitles | ≥95% word accuracy vs transcript on sample set | Hallucinated captions |
| Resolution / fps | Meets declared **native** generation or honest upscale label | Claiming “native 4K” after Lanczos |
| Export | Codec/bitrate/container match delivery preset | Soft 4K from soft 720p |

**Acceptance levels (never collapse):** (1) model ran → (2) valid MP4 → (3) visually acceptable → (4) professional category scorecard pass.

### Per-category extra gates

| Category | Extra professional criteria |
| --- | --- |
| 1 Cinematic | Multi-scene continuity; camera grammar; score/stem plan |
| 2 Animation | Style lock; character sheet fidelity; no photoreal-as-cartoon claim |
| 3 Podcasts | Speaker separation; A/B-cam rhythm; highlight clip usefulness |
| 4 Interviews / presenters | Eye-line; consent for likeness; lip-sync if avatar |
| 5 Product demos | Readable UI/product; step clarity; no invented automation |
| 6 Marketing | Hook ≤3s; CTA readable; brand/logo safe; platform crop |
| 7 Documentary / education | Claims labeled; pacing for comprehension; attribution |
| 8 Social / creator | Vertical safe areas; caption legibility; loop-friendly end |
| 9 Custom | Gates declared in brief and validated by engine |

---

## 2. Cross-cutting model & provider matrix

Statuses: **Owned viable** (self-host weights) · **Hosted API** · **Hybrid** · **Not for SaaS without legal** · **Research-only risk**.

### 2.1 Generative video

| Candidate | Tasks | Source | License / ToS notes | Res / duration (typical) | VRAM / host | Weights? | Own GPU? | Hosted? | SaaS fit | Quality notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Wan 2.2 TI2V-5B** | T2V, I2V | [HF](https://huggingface.co/Wan-AI/Wan2.2-TI2V-5B), [GitHub](https://github.com/Wan-Video/Wan2.2) | Apache-2.0 weights+code; user liable for illegal/harmful content | 720p (1280×704 / 704×1280), ~5s @ 24fps (frame_num 121) | Official ≥24 GB VRAM w/ offload; ~48 GB+ host RAM preferred; peak ~24–43 GB depending on offload | Yes | Yes | fal/others may host variants | **Good for owned clips** | Pro bar **not** met by ~2s pilots; short-clip engine |
| Wan 2.2 A14B MoE | T2V or I2V larger | Same org | Apache-2.0 (confirm card) | 480p/720p | Much higher VRAM (multi-GPU / 80 GB class) | Yes | Hard | Possible | Better quality, costly | Beyond $25 programme |
| **Runway Gen-4 / Gen-4 Turbo / Gen-4.5** | T2V, I2V, V2V, refs | [Runway Dev pricing](https://docs.dev.runwayml.com/guides/pricing/) | Commercial API ToS; credits | 5–10s typical | N/A (API) | No | No | **Required** | Strong SaaS path if ToS OK | Gen-4 ≈ **12 cr/s ($0.12/s)**; Turbo ≈ **5 cr/s ($0.05/s)** |
| **Kling** (via fal / Runway) | T2V, I2V, edit, lipsync endpoints | [fal pricing](https://fal.ai/pricing) | Provider ToS + Kling terms | Up to ~15s on some endpoints | N/A | No | No | Yes | Good motion/ads | fal ~**$0.07–$0.14/s** (variant-dependent; audio extras) |
| **Luma Ray 2** (fal) | T2V, I2V | fal / Luma | Provider ToS | 5s or 9s; 540p–1080p | N/A | No | No | Yes | Mid premium | fal ~**$0.50 / 5s @540p**; 720p 2×; 1080p 4× |
| Google Veo (via aggregators) | T2V/I2V + optional audio | fal / others | Strict enterprise ToS | Short clips | N/A | No | No | Yes | High quality, costly | ~**$0.20–$0.40/s** class on fal listings |
| CogVideoX-2B / 5B | T2V | HF | Apache-2.0 family (verify card) | Lower than Wan 720p bar often | 16–24 GB+ | Yes | Yes | Rare | Backup owned path | Generally weaker than Wan 2.2 TI2V for our bar |
| AnimateDiff / SVD-class | Short animation-ish | HF | Mixed; check per weight | Short | 8–24 GB | Yes | Yes | Some | **Not dedicated 2D pipeline** | Style inconsistent; not cartoon production |

### 2.2 Character consistency / image refs

| Candidate | Role | License | Notes |
| --- | --- | --- | --- |
| IP-Adapter / InstantID-class | Face/product lock into diffusion | Mixed OSS | Helps stills → I2V chain; not video-native lock |
| FLUX / SD3 / SDXL | Still generation for I2V seeds | Mixed (some non-commercial weights) | Prefer commercially clear cards; Runway Gen-4 Image is hosted alternative |
| Character sheets (manual) | Production discipline | N/A | Required for animation & cinematic continuity |

### 2.3 Speech, ASR, diarization, lip-sync, avatar

| Candidate | Tasks | License | VRAM / cost | SaaS notes |
| --- | --- | --- | --- | --- |
| **faster-whisper large-v3** | ASR | MIT | ~2–4 GB (+pipeline) | Strong owned ASR |
| **pyannote** diarization | Speakers | Code MIT; weights often **CC-BY-4.0** + gated accept | +2–3 GB | Attribution; HF token; commercial OK with conditions |
| WhisperX-class stacks | ASR + align + diarize | Bundle of licenses | ~5–10 GB full | Good podcasts path |
| **Piper / Kokoro / Indic TTS** | TTS | Mixed OSS — review voice terms | CPU/GPU | Lower cost; quality varies by locale |
| **ElevenLabs API** | TTS, clone | Paid commercial ToS | ~$0.04–$0.08 / 1k chars API list | High quality; consent for clones |
| Azure Neural TTS | TTS | Commercial Azure | API | Enterprise path already sketched in repo gates |
| **MuseTalk 1.5** | Lip-sync | Code MIT; weights “commercial OK” per authors; **deps** Whisper/VAE own licenses; NOTICE mentions HDTF commercialization communication | ~4 GB fp16 | Own GPU viable; QC required |
| Runway / Kling lipsync endpoints | Lip-sync hosted | API ToS | ~$0.14/video class on some fal listings | Faster to ship |
| Runway Avatar / MuseV+MuseTalk | Presenters | ToS / research | High | Consent mandatory |

### 2.4 Music / SFX / enhance

| Candidate | Role | Notes |
| --- | --- | --- |
| Epidemic / Artlist / licensed beds | Music | Prefer licensed libraries over random generative music for commercial |
| ElevenLabs Music / SFX APIs | Generative audio | ToS + cost; not free |
| Real-ESRGAN / BasicVSR++ / RIFE | Upscale / interpolate | OSS mixed; **enhances pixels, does not invent true 4K detail** |
| FFmpeg conventional | Stabilize lite, denoise lite, captions | Already in product; not AI |

---

## 3. Best practical stack per category

### 1 — Movies and Cinematic Films

| Layer | Recommendation |
| --- | --- |
| Primary generative | **Owned Wan TI2V-5B** for B-roll/establishing short shots; **Runway Gen-4 or Kling** for hero shots needing stronger motion |
| Continuity | Character/product stills → I2V; manual continuity bible; optional IP-Adapter stills |
| Assembly | Shared engine timeline + FFmpeg |
| Audio | Licensed score + optional ElevenLabs/Azure VO |
| **Not** | Single long Wan generate as “a film” |

**Pro quality path:** Multi-scene plan → many 5–10s hero clips (hosted) + owned fillers → human edit.  
**Within $25:** Only short owned Wan experiments — **not** pro cinematic.

### 2 — Animation and Cartoons

| Layer | Recommendation |
| --- | --- |
| Honest core | **Dedicated** 2D pipeline (Toon Boom/TVPaint/Cascadeur/Blender) **or** specialist animation models — **do not** ship Wan photoreal as “animation” |
| AI assist | Style-ref stills; limited AnimateDiff/SVD for motion graphics; image-sequence assembly |
| Character | Sheets + locking adapters; voice TTS + optional MuseTalk |
| **Blocked today** | No dedicated animation adapter in repo |

**Cost reality:** Highest incremental budget ($20–$80+ beyond current programme for weights/tools).

### 3 — Podcasts and Conversations

| Layer | Recommendation |
| --- | --- |
| Core | User audio + multi-cam/clips + FFmpeg edit |
| ASR / diarize | **faster-whisper + pyannote** (owned) or WhisperX |
| Captions | From ASR → SRT/VTT (already have exporters) |
| Highlights | ASR cues → reel packager (heuristic today) |
| Generative video | Optional; not required for pro podcasts |

**Pro quality** is mostly **audio + edit**, not T2V.

### 4 — Interviews and Presenters

| Layer | Recommendation |
| --- | --- |
| Conventional | Recorded presenter + B-roll |
| Avatar path | Portrait + TTS + **MuseTalk** (owned) or Runway avatar (hosted) |
| Consent | Explicit likeness/voice flags before jobs |
| TTS | ElevenLabs or Azure for pro; Piper for budget |

### 5 — Product and Project Demonstrations

| Layer | Recommendation |
| --- | --- |
| Core | **Uploaded screen captures** + narration (no fake browser automation) |
| Product beauty | Product still → **I2V** (Wan owned or Kling/Runway hosted) |
| TTS | Narration VO |
| Annotations | Timeline overlays / conventional graphics |

### 6 — Marketing and Advertising

| Layer | Recommendation |
| --- | --- |
| Hero generative | **Kling or Runway Gen-4 Turbo** for hooks; product I2V |
| Brand | Brand kit + logo safe; multiple variants |
| Voice | ElevenLabs for CTA VO |
| Owned Wan | Cheap variant exploration, not sole pro path |

### 7 — Documentary and Educational

| Layer | Recommendation |
| --- | --- |
| Core | Research claims UI + sourced B-roll + VO |
| Generative | Optional Wan/Runway B-roll **labeled illustrative, not fact** |
| ASR | Captions for lessons |
| **Never** | Auto-label generated claims as researched fact |

### 8 — Social and Creator Videos

| Layer | Recommendation |
| --- | --- |
| Formats | 9:16 first; delivery presets |
| Generative | Short Wan/Kling/Runway Turbo hooks |
| Repurpose | Long → Shorts via ASR highlights |
| Captions | Burn-in / Sidecar |

### 9 — Custom Video Production

| Layer | Recommendation |
| --- | --- |
| Engine | Validate declared modes/capabilities (Stage 1 engine) |
| Route | Only compatible adapters; refuse silent substitutions |

---

## 4. Cost analysis (planning estimates)

**Assumptions (unless noted):**  
- RunPod Secure **A40 ≈ $0.59/hr** (live catalog prior session).  
- Owned Wan ~**5–15 min GPU** per 5s clip at 30–50 steps (order-of-magnitude from A40 pilots).  
- Hosted rates: Runway Gen-4 Turbo **$0.05/s**, Gen-4 **$0.12/s**; Kling fal **~$0.07–$0.14/s**; Luma Ray2 fal **~$0.20/s effective @720p**.  
- ElevenLabs TTS **~$0.04–$0.08 / 1k chars**.  
- Engineering setup amortized separately.  
- Example videos for per-video calc (query truncated; these examples used):

| Example | Duration | Structure |
| --- | --- | --- |
| S | 15–30 s | 3–6 generative clips + assembly |
| M | 60–90 s | Mix generative + conventional |
| L | 3–5 min | Mostly conventional + sparse generative |

### 4.A One-time setup (shared platform vs category)

| Item | Low USD | High USD | Notes |
| --- | ---: | ---: | --- |
| Adapter hardening + job routing (already partial) | 0 (sunk eng) | 15k eng-time | Internal cost, not GPU |
| Owned Wan worker prod HA | 200 | 2,000 | Image, registry, secrets, CI |
| Wan weights storage (NVMe / volume) | 5 | 50 | ~32 GB TI2V-5B; recurring storage below |
| Premium hosted accounts (Runway/fal/ElevenLabs) | 0 | 500 | Min deposits / first month |
| ASR/diarize stack bring-up | 50 | 400 | GPU hours + eng |
| MuseTalk bring-up + QC harness | 100 | 800 | |
| Animation toolchain / licenses | 0 | 5,000+ | If real 2D/3D |
| Legal review (licenses/ToS/SaaS) | 1,000 | 10,000 | Often skipped; shouldn’t be |
| **Shared one-time (practical MVP)** | **~500** | **~5,000** | Excludes big legal/animation |

**$25 auth covers ≈ none of the “High” column.**

### 4.B Recurring infrastructure (monthly, mid-scale SaaS sketch)

| Item | Est. USD / month | Notes |
| --- | ---: | --- |
| 1× warm A40 or L40-class for owned Wan | 200–600 | Utilization-dependent; idle kills margin |
| ASR GPU (part-time) | 50–200 | Or CPU batch |
| Object storage + egress | 20–150 | Exports dominate egress |
| DB / Redis / workers | 30–100 | |
| Monitoring | 20–50 | |
| Hosted API float (Runway/fal/Eleven) | 200–5,000+ | Usage-driven |
| **Floor (owned-heavy, low traffic)** | **~400** | |
| **Pro hybrid (ads+cinematic)** | **~$2k–10k+** | |

### 4.C Per-video production cost estimates by category

Figures = **variable compute/API only** (not human editor time). Ranges = cheap owned-heavy → premium hosted-heavy.

| Category | Example S (15–30s) | Example M (60–90s) | Example L (3–5m) | Dominant cost driver |
| --- | ---: | ---: | ---: | --- |
| 1 Cinematic | $0.40–$8 | $2–$40 | $5–$120 | # of hosted hero seconds |
| 2 Animation | $1–$50 | $10–$200 | $50–$1,000+ | Tooling + artist time ≫ GPU |
| 3 Podcasts | $0.05–$1 | $0.20–$3 | $0.50–$8 | ASR GPU minutes |
| 4 Presenters | $0.20–$6 | $1–$25 | $3–$80 | Avatar/lip-sync + TTS |
| 5 Product demos | $0.10–$4 | $0.50–$15 | $1–$40 | Screen assembly cheap; beauty I2V optional |
| 6 Marketing | $0.50–$12 | $2–$35 | n/a (ads short) | Hosted T2V/I2V variants × N |
| 7 Documentary | $0.20–$6 | $1–$20 | $3–$50 | Mostly VO/ASR; sparse gen B-roll |
| 8 Social | $0.20–$5 | $1–$15 | $2–$30 | Short hosted hooks + captions |
| 9 Custom | $0.10–$20 | $0.50–$50 | $1–$100 | Whatever brief routes |

**Worked examples (order-of-magnitude):**

- **Marketing 20s / 4×5s Kling @ $0.10/s:** 20 × 0.10 = **$2.00** API + FFmpeg ≈ $0 → ~**$2/video** before retries (budget **2–3×** for QC fails).  
- **Owned Wan 6×5s on A40:** ~1–2 hr wall including loads → **~$0.60–$1.20** GPU at $0.59/hr (quality may fail pro bar).  
- **Podcast 60m ASR** faster-whisper on cheap GPU ~10–20 min → **~$0.10–$0.30**.  
- **Presenter 60s MuseTalk** on small GPU: tens of minutes → **~$0.30–$2** owned; hosted lipsync often **~$0.50–$3**.  
- **ElevenLabs 900 chars VO:** ~**$0.04–$0.08**.

Retries, safety rejects, and brand QC typically **multiply** generative cost by **1.5–3×**.

### 4.D Fit vs current $25 authorization

| Goal | Feasible on remaining ~$24 auth + ~$9 prepaid? |
| --- | --- |
| More owned Wan short-clip validation | **Yes** (bounded sessions) |
| In-app Wan E2E smoke | **Maybe** one careful session |
| Pro quality across **all nine** categories | **No** |
| Animation + avatar + ASR + premium ads | **No** — needs new funding (see funding doc: often **$50–$200+** first serious tranche) |

---

## 5. Recommended investment phases (no auto-spend)

| Phase | Spend class | Outcome |
| --- | --- | --- |
| P0 | $0 | Engine workflows, conventional paths, honest routing (in progress) |
| P1 | ≤ remaining $25 | In-app Wan E2E + ≥5s quality probes (Q-DUR); still not “all categories pro” |
| P2 | +$50–$150 | ASR/diarize owned; MuseTalk; ElevenLabs or Azure TTS pilot; limited Runway/fal ad tests |
| P3 | +$200–$1,000+/mo ops | Hybrid production: owned fillers + hosted heroes; monitoring; legal |
| P4 | Separate | Dedicated animation pipeline |

---

## 6. Integration complexity (for our repo)

| Capability | Repo today | Effort to production |
| --- | --- | --- |
| Wan owned T2V/I2V | Adapter + worker + A40 evidence | Medium — live E2E + HA |
| Runway/fal | Mock-tested adapters | Low–medium — keys + approval + ToS |
| ASR/TTS | Gated registries | Medium |
| MuseTalk | Catalog/gated presenter | Medium–high |
| Animation | Category honesty only | High |
| Music licensing | Not productized | Medium (vendor) |

---

## 7. Conclusions

1. **Professional, commercially usable video across all nine categories requires a hybrid multi-engine platform**, not Wan alone.  
2. **Podcasts and product demos** can reach pro quality largely with **conventional + ASR/TTS**.  
3. **Marketing and cinematic hero shots** likely need **hosted premium video APIs** for competitive motion quality.  
4. **Animation** needs a **dedicated** path; photoreal T2V is the wrong tool.  
5. **Current $25 lifetime authorization cannot fund professional multi-category quality**; it can only fund bounded owned-Wan validation and no-cost software.  
6. **Next funding ask** should separate: (a) owned inference runway, (b) hosted API float, (c) speech/avatar, (d) animation — with explicit approvals per bucket.

---

## 8. Investigation constraints checklist

- [x] No GPU provisioned  
- [x] No paid inference  
- [x] No weight downloads  
- [x] No subscriptions purchased  
- [x] Estimates labeled non-binding  
- [x] Licenses flagged for legal follow-up  

**Interactive summary canvas:** `canvases/video-pro-quality-cost-investigation.canvas.tsx` (Cursor canvases folder).
