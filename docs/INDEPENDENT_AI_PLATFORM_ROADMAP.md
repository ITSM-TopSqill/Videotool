# Independent AI Platform Roadmap

Long-term plan to own Universal AI Studio’s AI technology ecosystem.  
Governed by [PERMANENT_PRODUCT_DIRECTIVE.md](../PERMANENT_PRODUCT_DIRECTIVE.md).  
Video-specific research detail: [ADVANCED_VIDEO_AI_RESEARCH.md](./ADVANCED_VIDEO_AI_RESEARCH.md).

**Rules:** No weight downloads, paid APIs, GPU rental, or cloud spend without explicit approval. Open weights are bootstrap. External generation APIs are optional adapters only. Customers are browser-only; inference runs on owned remote workers. See also [CLOUD_GPU_INFERENCE_ARCHITECTURE.md](./CLOUD_GPU_INFERENCE_ARCHITECTURE.md).

---

## 1. Target owned stack

```
┌─────────────────────────────────────────────────────────────┐
│  Studios / Agents / Workflows (product UX we own)           │
├─────────────────────────────────────────────────────────────┤
│  Universal Intelligence Layer (orchestration we own)        │
│  • Capability registry  • Router  • Planners  • Agents      │
│  • Quality gates        • Eval harness  • Cost governor     │
├──────────┬──────────┬──────────┬──────────┬─────────────────┤
│  Video   │  Image   │  Speech  │  Text    │  Understanding  │
│  UVE     │  UIE     │  UAE     │  ULE     │  (ASR/VLM/…)    │
├──────────┴──────────┴──────────┴──────────┴─────────────────┤
│  Model backends (swappable): owned / open-weight / optional │
│  commercial adapters — never hard-wired into product APIs   │
├─────────────────────────────────────────────────────────────┤
│  Jobs · Assets · Elements · Usage · Render/Mux · Tenancy    │
└─────────────────────────────────────────────────────────────┘
```

| Engine | Domain | Bootstrap candidates (license review required) | Owned end-state |
| --- | --- | --- | --- |
| **UVE** Universal Video Engine | T2V / I2V / V2V / multi-shot | Wan 2.x (Apache-2.0 preferred), CogVideoX-2B research | Proprietary planner + fine-tuned backbone + critic |
| **UIE** Universal Image Engine | T2I / I2I / edit | Local ComfyUI + clear-license checkpoints; optional cloud adapters | Brand-safe fine-tunes + layout-aware pipelines |
| **UAE** Universal Audio Engine | TTS / ASR / lip-sync | Piper, Indic Parler-TTS, Whisper/IndicWhisper (after approval) | Multilingual voice packs + sync models |
| **ULE** Universal Language Engine | Content / research assist | Local Ollama / open LLMs; optional APIs | Fine-tuned brand/vertical assistants |
| **Registry** | Routing / inference metadata | In-repo capability records | Full model registry + A/B eval |

---

## 2. Work classification matrix (current host honesty)

Laptop context (as previously measured): ~7.65–8 GiB RAM, Intel Iris Xe, no CUDA. Unsuitable for Wan-class local video inference.

| Capability | Local now (no spend) | Needs stronger hardware | Needs train/fine-tune | Needs GCP later | Needs approval |
| --- | --- | --- | --- | --- | --- |
| Video conventional assembly (FFmpeg) | Yes — largely verified | Long/4K comfort | — | Object storage / workers | — |
| Video AI orchestration interfaces | Yes — Phase 1 | — | Later critic models | Scale workers | — |
| Owned T2V/I2V (Wan 2.2 TI2V-5B first) | Deployment package + worker stub + portable GPU adapters | RunPod A5000 24 GB (dev) | Brand LoRA later | GCP production workers | Weights + GPU rental approval ($25 proposed max, not permission) |
| Optional fal/Runway | Adapter code exists | — | — | Secrets | API keys + credits |
| Image composition (Sharp) | Yes | — | — | — | — |
| Image AI (ComfyUI/SD) | Adapter scaffold | GPU + VRAM | Brand LoRA | Hosted | Weights |
| Indian TTS / ASR | Adapter + status probes | Prefer GPU for Parler | Voice packs | — | Weights / Azure key |
| Presenters | Adapter stubs | GPU | — | — | MuseTalk/Runway |
| Content drafts | Demo + Ollama loopback | Larger local LLMs | Domain SFT | — | Optional paid LLM |
| Eval harness / golden prompts | Yes | — | Proprietary metrics models | Dashboards | — |
| Multi-tenant SaaS + GCP | App/RLS local | — | — | Cloud Run/SQL/GCS/Tasks | Infra spend |

---

## 3. Phased platform program

### Phase A — Directive + Video Studio completion (active)

- Incorporate permanent ownership into docs and architecture language.  
- Finish Video Studio product surface (nine modes; conventional verified; AI honest).  
- UVE Phase 1: `GenerativeBackend`, `ElementStore`, `ShotPlan`, `QualityGate` interfaces + benchmark harness **without** new weights.  
- Keep optional adapters gated.  
- **Defer GCP** until Video Studio complete.

### Phase B — Cross-studio owned orchestration

- Generalize video capability registry into a platform **Model/Capability Registry**.  
- Shared job patterns for image/speech/text generation (same approval gates).  
- Unified quality evaluation package (automated metrics + human rubric).  
- Still no mandatory paid providers.

### Phase C — First owned generative backbones (approval-gated)

- Video: **Wan 2.2 TI2V-5B** on **RunPod RTX A5000 24 GB** via `infra/gpu/wan22-ti2v-a5000` → inspected T2V/I2V MP4s + published scores.  
- Fallback A40 48 GB only with separate approval if A5000 OOMs after offload.  
- Forbid hosted Wan APIs / RunPod public gen endpoints as substitutes.  
- Image: approved open checkpoint via ComfyUI or equivalent → inspected PNGs.  
- Speech: approved Indic TTS + Whisper-family ASR → inspected audio/transcripts.  
- Document commercial-use license reviews before any production use.  
- Keep worker image portable to **GCP** for later production.

### Phase D — Consistency, fine-tuning, proprietary IP

- Element / brand reference packs across video and image.  
- Consented fine-tunes (product LoRAs, voice packs, copy style).  
- Multi-shot / multi-page planners with continuity controllers.  
- Begin proprietary planner and quality-critic training when data + budget allow.

### Phase E — Platform intelligence & go-to-market infra

- Agent workflows spanning studios (brief → assets → calendar → publish).  
- BI and marketing automation on **measured** analytics only.  
- GCP production topology after Video Studio acceptance.  
- Optional commercial adapters remain secondary bridges, never core identity.

### Phase F — Differentiation

- Proprietary models and workflows as primary customer value.  
- Public benchmark comparisons only with published scores — never marketing parity claims without evidence.

---

## 4. Per-domain near-term engineering (no approval needed)

| Domain | Next owned work (local) |
| --- | --- |
| Video | UVE interfaces, shot planner schemas, golden-prompt bank, quality-gate stubs; close remaining conventional NLE gaps |
| Image | Keep ComfyUI adapter replaceable; job/status honesty; brand/layout pipelines without claiming AI |
| Speech/ASR | Keep approval-gated adapters; pipeline wiring for highlights already present |
| Text | Provider-neutral drafts; ban demo-as-AI in production (already) |
| Registry | Extend `features/ai-video/provider-registry.ts` pattern to image/speech/text status APIs |
| Eval | Shared rubric docs + JSON result store for future runs |

---

## 5. Genuine approval list (only these need user OK)

1. GPU host / cloud GPU budget for owned video or image inference.  
2. Model weight downloads (Wan, CogVideoX, Indic Parler-TTS, Whisper/IndicWhisper, SD/Flux-class image, MuseTalk, etc.).  
3. Paid API keys and spend caps (fal, Runway, Azure TTS, optional LLM APIs).  
4. GCP project provisioning and ongoing cloud spend.  
5. Legal counsel for ambiguous commercial licenses (e.g. some LTX/Hunyuan/CogVideoX-5B terms).  
6. Real-money billing / payment processors.

Routine engineering (schemas, adapters, tests, UI, FFmpeg/Sharp pipelines, docs) does **not** require repeated approval.

---

## 6. Success criteria (platform-level)

- Every studio capability routes through owned orchestration.  
- Removing any optional paid adapter leaves the product operable (degraded to owned/open or honest unavailable).  
- Checklist items never mark AI as Verified working without inspected outputs.  
- Progressive proprietary model IP replaces bootstrap weights over time, with documented eval scores.
