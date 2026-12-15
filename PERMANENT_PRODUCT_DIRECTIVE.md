# Permanent Product Directive — Universal AI Studio

**Status:** Permanent product requirement (not optional, not deferred scope).  
**Effective:** 25 November 2026.  
**Authority:** This directive governs architecture, requirements, roadmap, and claims. It does not discard existing working implementation.

Related records:

- [PRODUCT_VISION.md](./PRODUCT_VISION.md) — product scope and customer modules
- [REQUIREMENT_CHECKLIST.md](./REQUIREMENT_CHECKLIST.md) — cumulative acceptance statuses
- [ROADMAP.md](./ROADMAP.md) — delivery order and milestones
- [DEVELOPMENT_REPORT.md](./DEVELOPMENT_REPORT.md) — evidence and honest limitations
- [docs/ADVANCED_VIDEO_AI_RESEARCH.md](./docs/ADVANCED_VIDEO_AI_RESEARCH.md) — video capability research
- [docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md](./docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md) — long-term owned AI stack
- [docs/CLOUD_GPU_INFERENCE_ARCHITECTURE.md](./docs/CLOUD_GPU_INFERENCE_ARCHITECTURE.md) — browser UX + remote owned GPU inference
- [infra/gpu/wan22-ti2v-a5000/README.md](./infra/gpu/wan22-ti2v-a5000/README.md) — first Wan 2.2 experiment package (folder name historical; **L40 recommended**, A5000 blocked on host RAM)
- [docs/VIDEO_STUDIO_FEATURE_SPEC.md](./docs/VIDEO_STUDIO_FEATURE_SPEC.md) — Video Studio feature specification and acceptance statuses

---

## 1. Ownership principle

Universal AI Studio must become an **independent, comprehensive AI technology and production platform**. We develop and eventually **own** the technology ecosystem behind the product.

We must build and progressively own:

| Layer | Intent |
| --- | --- |
| AI orchestration and intelligence | Routing, planning, tool/agent coordination we control |
| AI workflow and agent systems | Multi-step creative and marketing workflows |
| Video generation and processing | Generative + conventional pipelines under our orchestration |
| Image generation and editing | Generative + composition pipelines under our orchestration |
| Voice, speech, and audio | TTS, ASR, mixing, lip-sync — adapters replaceable |
| Content and language intelligence | Copy, research assist, multilingual drafting |
| Design and presentation automation | Layout, templates, brochure/presentation automation |
| Model registry, routing, inference | Capability registry; backends swappable without product redesign |
| Evaluation, QA, optimization | Benchmarks, quality gates, cost/latency optimization |
| Business intelligence and marketing automation | Analytics, campaigns, recommendations from measured data |

Wherever technically and economically feasible, we progressively **develop, fine-tune, and train proprietary models**. Open-weight models are **starting technology**, not our permanent product identity.

---

## 2. Technology independence

1. **Open weights = bootstrap**, not brand identity. Prefer Apache-2.0 / commercially clear licenses; review every candidate separately.
2. **External paid AI providers are optional adapters**, never mandatory dependencies. The product must function and progress without them.
3. Every external model or provider needs separate review of: code license, weight license, commercial use, data handling, and deployment constraints.
4. Any model or provider must be **replaceable** without redesigning product UX, data models, or job orchestration.
5. **No** external provider activation, model-weight downloads, GPU provisioning, or cloud spending **without explicit authorization**.
6. **Customers never run local AI infra.** Browser UX submits jobs; **our remote workers** run inference on GPUs we control.
7. **GPU providers are infrastructure adapters only.** Initial development: **RunPod Secure Cloud**. **A40 Wan 2.2 TI2V-5B pilot is the preserved reference** (completed under chat authorization). **L40 is not a required milestone.** **A5000 is blocked** (25 GB host RAM insufficient for official offload). Planned production: **GCP**. Never hard-depend on RunPod-specific APIs. Never substitute RunPod public generation endpoints or hosted Wan APIs for owned inference.
8. Prior pilot budgets were **not** standing authorization for new spend. **No new GPU/API spend without fresh explicit authorization.** No auto-retry of paid jobs; destroy idle GPUs promptly after any future approved runs.

Honest labeling is mandatory: never claim AI generation when the path is conventional media processing (e.g. FFmpeg assembly, Sharp composition, deterministic demos).

---

## 3. Complete product scope

Preserve and progressively implement every planned module:

- Video Studio — **complete multi-purpose AI Video Production Studio** (not merely Text-to-Video): cinematic/film, animation/cartoons, podcasts/conversations, interviews/presenters, product/project demos, marketing/advertising, documentary/educational, social/creator, and custom productions; nine generation modes; intelligent production planner; multi-engine registry; professional editor; owned GPU workers; internationalization; commercial SaaS tenancy  
- Image and Design Studio (Creative / Design)  
- Voice and Audio Studio (voice/speech capabilities; may ship inside Video first)  
- Content Studio  
- Brochure Studio  
- Presentation Studio  
- Template Studio  
- Campaign and Content Calendar  
- Social Publishing  
- Analytics  
- Industry and Business Intelligence (optional packs + BI)  
- Shared Asset Library  
- Multi-tenant commercial SaaS platform  

Do **not** shrink this scope to match current laptop hardware. Classify work instead (see §4).

### 3.1 Video Studio permanent rules

1. Preserve all nine original generation modes and the full advanced capability list (script/storyboard, research, multi-scene, ASR/TTS, presenters, enhancement, highlights, i18n, multitrack editor).
2. Wan 2.2 is **one engine** inside a multi-provider registry — never force every workflow through one model.
3. Successful inference ≠ professional quality ≠ in-app product acceptance (four distinct levels).
4. The A40 Wan pilot is the **reference evidence**; L40 is not mandatory. No further GPU spend without new explicit authorization.
5. Production categories and planner live inside the unified Video Studio — no disconnected fake demo pages.
6. **Video-only phase:** other studios (Design, Brochure, Presentation-as-studio, Content-as-studio, Template, Calendar, Publishing, Analytics, Industry Manager expansion) are **on hold** — preserve code, do not expand — see `docs/VIDEO_ONLY_PHASE.md`.

---

## 4. Development priority and work classification

**Active priority:** complete Video Studio first — all creation modes and their *real* underlying capabilities (conventional paths verified where AI is blocked; AI paths owned remote inference, never simulated as AI). Track each mode on dimensions **A–G** (UI, backend/DB, conventional, AI integration, successful AI inference, quality, editing/export).

Continue **local product development** on this workstation. Prepare GPU deployment packages without renting. **Defer GCP production infrastructure** until Video Studio is complete or explicitly blocked; RunPod is the approved *direction* for the first GPU experiment only after spend authorization.

Separate every blocked or expensive item into exactly one bucket:

| Bucket | Meaning | Example |
| --- | --- | --- |
| **Local now** | Implementable on current host without spend | Job APIs, planners, FFmpeg assembly, UI, tests, orchestration interfaces |
| **More powerful hardware** | Needs GPU/RAM beyond this laptop | Self-hosted Wan T2V, local ComfyUI SDXL |
| **Model training / fine-tuning** | Needs datasets + training compute | Brand LoRAs, proprietary planner/critic |
| **Future GCP infrastructure** | Cloud Run, Cloud SQL, GCS, Tasks, Secret Manager | Production multi-region deploy |
| **Explicit financial or licensing approval** | Spend, keys, weight downloads, legal commitments | fal/Runway credits, Wan weights, Indic TTS weights |

---

## 5. Engineering standards

1. Keep **REQUIREMENT_CHECKLIST.md**, **ROADMAP.md**, and **DEVELOPMENT_REPORT.md** as authoritative cumulative records.
2. Track each feature as one of:  
   `Not started` · `In development` · `Implemented but unverified` · `Verified working` · `Blocked by hardware, external dependency or approval`
3. Never claim AI functionality that is only simulated or conventional media processing.
4. Make **routine technical decisions autonomously**. Ask only for: spending, credentials, legal commitments, significant infrastructure, or other reserved decisions.
5. **Preserve all existing progress.** Do not restart or discard working implementation to “clean-slate” ownership.

---

## 6. Architecture ownership (non-negotiable)

The product **must own**:

- Model orchestration and capability registry  
- Generation / editing pipelines and workflow engines  
- Job management, usage ledger hooks, cancel/retry  
- Asset and Element management  
- Quality evaluation harnesses  
- Rendering/mux where we use conventional tools (FFmpeg, Sharp, OOXML exporters)

External systems may attach through **optional adapters** behind that owned layer.

Current Video Studio already follows this pattern in part (`features/ai-video` registry + gated adapters + `video_generation_jobs`). Extend the same pattern to image, speech, text, presenters, and future domains.

---

## 7. Immediate incorporation actions

1. Publish this directive and the long-term independent AI roadmap.  
2. Align PRODUCT_VISION technology direction with ownership + optional adapters.  
3. Add checklist items for owned platform layers (without removing Video Studio detail).  
4. Continue Video Studio priority: conventional completeness + Universal Video Engine Phase 1 (orchestration/benchmarks) without weight downloads.  
5. Report implementation, tests, limitations, and genuine blockers honestly.
