# Advanced Video AI Research and Independent Development Strategy

**Document status:** Research and architecture planning (25 November 2026).  
**Scope:** Capability benchmarks of leading platforms as *inspiration and quality targets*, plus a plan to build Universal AI Studio’s own modular video-generation stack.  
**Non-goals:** This document does **not** require Google Veo, OpenAI Sora, Runway, Kling, or Adobe Firefly as product dependencies. Optional adapters may call external APIs later; the product must remain operable without them.

**Honesty rules**

- Confirmed = stated in official docs, model cards, tech reports, or reproducible third-party measurements.  
- Marketing / unverified = demos, blog adjectives, or informal claims without measurable criteria.  
- We do **not** claim parity with any commercial platform until our own benchmark suite shows it.  
- FFmpeg assembly is **not** AI video generation.  
- No large weights downloaded, no GPUs provisioned, no paid APIs activated for this research pass.

Related existing docs: `docs/VIDEO_AI_ENGINES.md` (adapter/cost gates), `docs/VIDEO_AI_PROVIDER_COMPARISON.md` (earlier provider matrix).

---

## 1. Platform capability comparison (research benchmarks)

Legend: **C** = confirmed in public docs/tech reports · **M** = strong marketing / demo claim · **U** = unclear or deprecated · **—** = not a primary product claim.

| Capability | Google Veo 3 / 3.1 | OpenAI Sora 2 (historical) | Runway Gen-4.x / Aleph | Kling 3 / 4 | Adobe Firefly (hub) |
| --- | --- | --- | --- | --- | --- |
| Text-to-video | **C** — Gemini/Veo API | **C** historically; **API shut down 24 Sep 2026** | **C** (e.g. Gen-4.5) | **C** | **C** via native + partner models |
| Image-to-video | **C** | **C** (image reference) | **C** (e.g. Gen-4 Turbo) | **C** | **C** |
| Video-to-video / edit | **C** extension / first–last frame (Veo 3.1) | **C** edit + extend historically | **C** Aleph 2.0 keyframe-propagated edits | **C** edit up to ~30s (Kling 4) | **C** via partner edit models |
| Reference-guided generation | **C** up to 3 reference images (Veo 3.1) | **C** characters + input reference | **C** model-dependent | **C** Elements / Omni refs (up to many assets on Kling 4) | **C** Elements tagging in Kling-in-Firefly |
| Character / object consistency | **C** (refs + multi-scene claims) | **C** reusable non-human characters (≤2) | **M/C** model-dependent | **C** Elements / multi-shot consistency | **C** Elements |
| Temporal consistency / physics | **M/C** tech report + product claims | **M** | **M/C** Gen-4.5 physics/prompt adherence claims | **M/C** physics-aware motion claims | Inherits partner model |
| Camera / cinematic control | **M** cinematic styles; params limited in API | **M** prompt-driven | **C/M** apps + prompting | **C** motion control / multi-shot | **C** camera menus on selected models |
| Scene transitions / continuity | **C** first–last frame; scene extension | **C** extension historically | **C** Aleph edits | **C** multi-shot sequences | Partner-dependent |
| Long-form | **C** extension chaining (minute-scale *claimed* via successive clips) | **C** historically up to 20s + extend to ~120s | Short native clips; workflows stitch | **C** up to **30s** single take (Kling 4) | Partner-dependent |
| Native audio + speech | **C** native AV joint generation (Veo 3 tech report) | **C** historically | Model-dependent; SFX tools separate | **C** sync audio / dialogue claims | Kling path emphasizes sync audio |
| AI presenters / avatars | Not primary Veo surface | Not primary | **C** avatar APIs on Runway Dev | **C** avatar / lip-sync features | Limited / partner |
| Enhancement / upscaling | Separate Google tooling ecosystem | Separate | Edit/restyle routes | Edit routes | Firefly edit + Adobe apps |
| Multi-shot storytelling | Extension + refs | Multi-shot instruction claims historically | Workflows / Agent | **C** up to 6 shots (Kling 3) / long takes (4) | Kling-in-Firefly multishot |

### Confirmed clip / quality envelopes (public docs — not our measurements)

| System | Public envelope (approx.) | Notes |
| --- | --- | --- |
| Veo 3.1 | 4 / 6 / 8 s; 720p–4K (constraints on duration/refs); 24 fps; native audio | Preview/GA availability has changed over 2025–2026; check live Gemini docs before planning |
| Sora 2 | Was 4–20 s; Pro 1080p; characters; extend/edit | **Videos API deprecated Sep 2026** — useful as historical quality bar only |
| Runway Gen-4 Turbo / 4.5 | Short clips (commonly ≤10 s class on Dev API); credit pricing | Strong API surface for product integration research |
| Kling 4 | 3–30 s; many references; keyframes; edit | Strong long-take + reference benchmark |
| Firefly | Multi-model hub (Runway, Kling, native) | Benchmark for *product UX* (model picker, Elements), not a single backbone |

**Takeaway for Universal AI Studio:** Leading systems converge on (1) latent diffusion / transformer denoisers, (2) conditioning (text, image, video, identity refs), (3) short-clip generation with *orchestration* for longer stories, (4) increasingly joint audio–video, (5) identity/reference packs for brand consistency. Our independence strategy mirrors those *capability layers*, not their closed weights.

---

## 2. Technical research and findings

### 2.1 Shared technical pattern (confirmed across papers/docs)

1. **Latent video diffusion / flow** — Encode frames (and sometimes audio) to latents; denoise with a spatiotemporal transformer or DiT-style backbone (Veo 3 tech report describes joint video+audio latent diffusion).  
2. **Conditioning stacks** — Text embeddings, image CLIP/VAE features, optional identity/reference tokens, first/last frame, prior clip for extension.  
3. **Temporal modules** — 3D attention, temporal layers, or causal/autoregressive extensions for longer clips.  
4. **Post / control** — ControlNet-like motion/camera, IP-Adapter-style identity, RIFE/AMT frame interpolation, Real-ESRGAN-class upscalers (often separate models).  
5. **Product orchestration** — Job queues, safety filters, watermarking/provenance, multi-shot planners — *software we must own*.

### 2.2 What closed platforms teach us (without copying weights)

| Lesson | Product implication |
| --- | --- |
| Short native generation + extension beats one giant forward pass | Multi-scene storyboard + clip stitching + identity packs |
| References beat prompt-only for brands | First-class “brand / character / product Element” assets |
| Native audio is a differentiator | Joint AV model *or* tight TTS + lip-sync + mix pipeline |
| Consistency is a system property | Embedding stores + reference injectors + QA metrics |
| UX hubs (Firefly) win on choice | Capability registry with swappable backends |

### 2.3 Current Universal AI Studio baseline (honest)

| Layer | Status |
| --- | --- |
| Conventional FFmpeg assembly, jobs, assets, reels, captions | Verified for short HD/Full HD |
| Optional cloud adapters (fal / Runway) + approval gates | Code complete; **no live generation verified** |
| Owned generative backbone | **Not started** (no weights installed) |
| Quality benchmark harness vs Veo/Sora/Kling demos | **Not started** |

---

## 3. Independent implementation opportunities

Build **Universal Video Engine (UVE)** — our orchestration — around legally usable open weights and our pipelines. Platform-wide ownership is governed by [PERMANENT_PRODUCT_DIRECTIVE.md](../PERMANENT_PRODUCT_DIRECTIVE.md) and [INDEPENDENT_AI_PLATFORM_ROADMAP.md](./INDEPENDENT_AI_PLATFORM_ROADMAP.md).

| Opportunity | Approach | Depends on approval? |
| --- | --- | --- |
| Core T2V / I2V | Self-host **Wan 2.2** family (Apache-2.0) or **CogVideoX-2B** (Apache-2.0) on rented GPU | Yes — weights + GPU |
| Longer / AV | Evaluate **LTX-2.5** (community license; revenue threshold) for native audio | Yes — license + GPU |
| Identity consistency | IP-Adapter / reference adapters + our Element store | Model downloads |
| V2V / restyle | ControlNet / VACE-class open workflows; optical-flow guided edit | Weights |
| Upscale / interpolate | Real-ESRGAN video + RIFE/AMT | Smaller downloads |
| Speech / lip-sync | Indic Parler-TTS + MuseTalk / Wav2Lip-class | Weights |
| Understanding / highlights | Whisper/IndicWhisper + embedding similarity + LLM shot planner | Weights / optional LLM |
| Proprietary workflow engine | Already started: jobs, capability registry, storyboard, reel packager — extend into UVE planner | No (code only) |

Optional external adapters remain **non-mandatory** fallbacks when customers bring their own keys.

---

## 4. Recommended model architectures (independent stack)

### 4.1 Target reference architecture (owned)

```text
┌─────────────────────────────────────────────────────────────┐
│  Universal Video Engine (orchestration we own)              │
│  Capability Registry · Planner · Safety · QA · Jobs · Assets│
└───────────────┬─────────────────────────────┬───────────────┘
                │                             │
     ┌──────────▼──────────┐       ┌──────────▼──────────┐
     │ Generative backends │       │ Understanding stack │
     │ T2V/I2V/V2V workers │       │ ASR · CLIP · LLM    │
     └──────────┬──────────┘       └──────────┬──────────┘
                │                             │
     ┌──────────▼─────────────────────────────▼──────────┐
     │ Post: interpolate · upscale · lip-sync · FFmpeg mix│
     └───────────────────────────────────────────────────┘
```

### 4.2 Backbone recommendation (subject to license counsel)

| Tier | Model | Role | License snapshot (re-verify before use) |
| --- | --- | --- | --- |
| **Primary open commercial candidate** | **Wan 2.1 / 2.2** (Alibaba) | T2V, I2V, animate variants | **Apache-2.0** — strong SaaS fit pending counsel review |
| Entry / research | **CogVideoX-2B** | Smaller T2V experiments | Apache-2.0 |
| AV-native evaluation | **LTX-2.5** | Joint video+audio | Community license; **~$10M revenue commercial threshold** — counsel required |
| Avoid as default SaaS core | HunyuanVideo 1.5, MiniMax H3, CogVideoX-5B | Territory / registration / visit caps | Restrictive for global SaaS |
| Enhancement | Real-ESRGAN, RIFE/AMT | Upscale / interpolation | Typically permissive — verify each card |
| Speech | Indic Parler-TTS | Multilingual Indian TTS | Apache-2.0 |
| Lip-sync | MuseTalk / similar | Presenters | Verify card before commercial |

### 4.3 Proprietary IP we should build (not just wrap weights)

1. **Shot planner** — brief → multi-shot JSON with camera verbs, duration, Element IDs.  
2. **Element registry** — character/product/location embeddings + approved reference packs + consent metadata.  
3. **Temporal continuity controller** — seed/noise scheduling + last-frame conditioning between shots.  
4. **Quality gates** — flicker, identity drift, subtitle sync, brand-color checks.  
5. **Customer fine-tune pipeline** — LoRA/adapters on consented brand footage (legal review required).

---

## 5. Open-source licensing and commercial-use review

**Not legal advice.** Re-read full LICENSE files before any download or customer launch.

| Asset | Commercial posture (public summaries) | Action |
| --- | --- | --- |
| Wan 2.x | Apache-2.0; authors claim no rights over generations (per project README summaries) | Preferred open backbone candidate |
| CogVideoX-2B | Apache-2.0 | Good small research path |
| CogVideoX-5B | Registration + visit caps for commercial | Avoid as default |
| LTX-2.x | Free under revenue threshold; paid agreement above | OK for early stage; watch revenue |
| HunyuanVideo | Territorial exclusions (EU/UK/KR) + MAU caps | Poor global SaaS default |
| FFmpeg | LGPL/GPL components | Already used for *assembly*; keep AI separate |
| Training data | Must be licensed / consented / filtered | Build policy before fine-tuning |

Add watermarking / synthetic-media disclosure for jurisdictions that require it (e.g. EU AI Act transparency).

---

## 6. Training and fine-tuning opportunities

| Stage | Data | Method | Risk |
| --- | --- | --- | --- |
| 0 | None | Prompt + reference conditioning only | Lowest |
| 1 | Customer brand kits + product stills (consent) | IP-Adapter / reference-only | Privacy |
| 2 | Short consented product clips | LoRA on Wan/CogVideoX | Overfitting, leakage |
| 3 | Multi-customer anonymized motion corpus | Domain adapters (eCommerce, education) | Legal review |
| 4 | Joint AV fine-tune | Requires AV-capable backbone | Cost |

**Do not** scrape closed demos or ToS-prohibited content to “match” Veo/Sora. Use licensed corpora, customer uploads with contracts, and synthetic data we generate ourselves under policy.

---

## 7. Hardware and compute requirements

| Workload | Minimum practical | Recommended for SaaS staging | Notes for *this* laptop |
| --- | --- | --- | --- |
| Wan 2.1 T2V-1.3B | ~8 GB VRAM class | RTX 4090 / A10 | **Not practical** (Iris Xe, ~7.65 GiB RAM) |
| Wan 2.2 14B-class | 24–80 GB depending on quant/offload | A100/H100 or multi-GPU | Remote only |
| LTX-2.5 | ≥32 GB NVIDIA guidance | A100 40/80 GB | Remote only |
| Whisper medium ASR | CPU possible | GPU preferred | CPU OK for batch after approval |
| Indic Parler-TTS | ~2–4 GB weights | Small GPU or CPU | Approval to download |
| FFmpeg assembly | Current host OK | Scale workers later | Already verified short HD |

**Strategy:** develop orchestration + conventional Video Studio fully on the laptop; run generative workers on **approved** remote GPU (self-host or rented) without making closed APIs mandatory.

---

## 8. Quality benchmarks (to be owned by us)

We will not claim “matches Kling/Veo” until these suites pass with published numbers.

### 8.1 Automatic metrics (per clip)

- **FVD / FID-vid** (or contemporary alternatives) on held-out prompts  
- **CLIP / ViCLIP text–video alignment**  
- **Temporal consistency** — warping error / flicker index  
- **Identity similarity** — face/product embedding cosine across shots  
- **Audio–video sync** — onset alignment / lip landmark error when AV present  
- **Safety** — NSFW / PII / copyright filters

### 8.2 Human evaluation rubric (1–5)

Prompt adherence · Motion realism · Temporal coherence · Brand/identity consistency · Audio quality · Editability for marketing use.

### 8.3 Golden prompt set

Maintain a fixed public-safe prompt bank (product hero, talking presenter, multi-shot street scene, physics stress tests). Compare: our open stack vs optional paid backends vs published demo stills (qualitative only).

---

## 9. Phased roadmap: current → advanced independent video AI

### Phase 0 — Complete Video Studio product surface (current priority)

- Finish conventional editing, exports, jobs, credits ledger hooks, Indian TTS/ASR **pipelines** (adapters already sketched).  
- Keep optional fal/Runway adapters gated.  
- **Defer GCP infra** until Video Studio acceptance.  
- Deliverable already started in-repo; AI generation still approval-blocked.

### Phase 1 — Owned orchestration (no new weights yet)

- Formalize **Universal Video Engine** interfaces: `GenerativeBackend`, `ElementStore`, `ShotPlan`, `QualityGate`.  
- Multi-shot planner producing structured plans from briefs.  
- Benchmark harness scaffolding (metrics runners without models).  
- **Approval:** none beyond engineering time.

### Phase 2 — First owned generative path (requires approval)

- Download **Wan 2.2 TI2V-5B** or **Wan 2.1 1.3B** on approved GPU host.  
- Wire as default `local-wan` backend behind capability registry.  
- Prove T2V/I2V with inspected MP4s; publish Phase-2 benchmark scores.  
- **Approval:** weight download + GPU budget.

### Phase 3 — Consistency & multi-scene

- Element packs + reference injection.  
- Shot-to-shot last-frame / latent carry.  
- Brand LoRA playground (consented data only).  
- **Approval:** storage + GPU + data-policy sign-off.

### Phase 4 — Audio, presenters, understanding

- Indic Parler-TTS + lip-sync.  
- ASR-driven highlight discovery (replace keyword stub with embeddings).  
- Native AV evaluation (LTX or Wan S2V variants if license OK).  
- **Approval:** model downloads.

### Phase 5 — Enhancement & long-form productization

- Upscale / interpolate workers.  
- Story-length assembly with automatic B-roll generation.  
- Optional customer-key cloud adapters remain secondary.  
- **Approval:** production GPU capacity; still **no** requirement on Veo/Sora/Kling.

### Phase 6 — Differentiation

- Proprietary planner + quality critic models.  
- Vertical packs (commerce, education, newsroom).  
- Only then compare publicly to closed platforms with published benchmarks.

---

## 10. Architecture ownership checklist

The platform **must own**:

| Component | Owner | External optional? |
| --- | --- | --- |
| Model orchestration / capability registry | Universal AI Studio | Adapters yes |
| Generation pipelines & job management | Universal AI Studio | — |
| Editing workflows & storyboard | Universal AI Studio | — |
| Quality evaluation | Universal AI Studio | — |
| Asset / Element management | Universal AI Studio | — |
| Rendering / mux (FFmpeg) | Universal AI Studio | — |
| Closed APIs (Veo, Runway, Kling, …) | Never required | Optional only |

---

## 11. Immediate approval requirements (genuine only)

No spend was incurred for this document. Future progress that *does* need your OK:

1. **GPU host + Wan 2.2 / 2.1 weights** — first owned T2V/I2V path.  
2. **Indic Parler-TTS (+ optional MuseTalk) weights** — Indian voice + presenters.  
3. **Whisper / IndicWhisper weights** — ASR and real highlight discovery.  
4. *(Optional)* Paid fal/Runway keys — temporary quality/latency bridge, never a hard dependency.  
5. Legal counsel pass on LTX / Hunyuan / CogVideoX-5B if those enter production.

---

## 12. Sources (public)

- Google DeepMind / Gemini: Veo 3 tech report; Veo 3.1 Gemini API docs; Google Developers Blog (Veo 3 / 3.1).  
- OpenAI: Sora Videos API guide (historical); deprecations (Videos API / sora-2 shutdown 24 Sep 2026); Sora 2 prompting guide.  
- Runway / Adobe / Kling: product and Firefly partner pages (Gen-4.5, Aleph 2.0, Kling 3/4 capabilities).  
- Open weights: Hugging Face model cards / licenses; third-party 2026 surveys of Wan, LTX, Hunyuan, CogVideoX (verify primary LICENSE files before use).

---

*End of research document. Implementation continues under Phase 0–1 without activating paid services or downloading weights until approved.*
