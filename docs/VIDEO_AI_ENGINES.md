# Video Studio — AI engines, costs, and SaaS recommendation

**Status:** hosted fal.ai adapter is implemented with MiniMax H3 Max Turbo as the budget default. Actual AI outputs remain unverified until an API key is configured and a paid provider run is explicitly approved.

Hardware here: ~7.65 GiB RAM, Intel Iris Xe (no CUDA). Local diffusion video models are **not practical** on this laptop, so hosted per-output APIs are the chosen path.

## Recommended commercial SaaS combination

| Capability | Primary (production) | Fallback | Why |
| --- | --- | --- | --- |
| Text / Image / Video-to-Video / enhancement | **fal.ai** — MiniMax H3 Max Turbo for budget T2V/I2V (+ configurable Kling route for premium transforms) | Runway Dev router (`gen4_turbo` / `gen4.5` / Kling routes) | Single `FAL_KEY`, queue API, pay-per-second, no GPU ops burden |
| Indian-language TTS | **Self-host AI4Bharat Indic Parler-TTS** (Apache-2.0) on a small GPU VM | Azure Neural TTS Indic voices (paid) | Best Indic coverage for SaaS margins; cloud TTS as burst capacity |
| ASR / transcription | **faster-whisper** (or Whisper large-v3) on CPU/GPU worker; Indic via **IndicWhisper / IndicConformer** | OpenAI Whisper API / Azure Speech | Local for privacy/cost; cloud for burst |
| Presenters / avatars | **Runway avatar_videos** API (when approved) | MuseTalk + face pipeline on GPU worker | Commercial avatar path without training faces in-app first |
| Auto highlights / reels | ASR transcript + semantic scoring (local LLM or cloud text model) → existing reel packager | Manual ranges (already shipped) | Highlights need speech understanding; packaging stays conventional |

**Not recommended on this laptop for production AI video:** Wan2.1 / Wan3 local PyTorch weights (VRAM). Use fal/Runway for generation; keep FFmpeg for assembly only.

## Capability matrix

### 1–4. Video generation & enhancement

| Engine | Modes | Runs here? | License / cost | Integration |
| --- | --- | --- | --- | --- |
| fal MiniMax H3 Max Turbo | T2V, I2V | Remote only | Listed at $0.015/s; 5s ≈ **$0.075** (verify current endpoint rate/settings) | Adapter `fal` |
| fal Kling 2.5 Turbo Pro | T2V, I2V | Remote only | Listed at $0.07/s; 5s ≈ **$0.35** | Adapter `fal` (manual premium route configuration) |
| Google Veo 3.1 Fast | T2V, I2V | Remote only | $0.10/s at 720p with audio; $0.12/s at 1080p with audio | Direct Gemini API or fal route |
| fal Kling 4.0 | T2V, I2V, V2V edit | Remote only | ~$0.157/s 720p, ~$0.235/s 1080p | Adapter `fal` (model override) |
| Runway Dev | T2V, I2V, V2V routes, avatars | Remote only | 1 credit=$0.01; `gen4_turbo` **5 cr/s ($0.05/s)**; `gen4.5` **12 cr/s ($0.12/s)** | Adapter `runway` |
| Wan2.1 / Wan3 local | T2V/I2V | Needs discrete GPU + multi‑GB weights | Free compute if self-hosted; disk/electricity | Adapter `wan21` (CLI); **blocked without weight approval** |

**Image-to-Video note (Nov 2026):** Conventional still-scene assembly is product-ready and tested. Genuine AI motion candidates (license/VRAM/input limits) are enumerated in `listImageToVideoAiModelCandidates()` inside `features/video-studio/image-to-video.ts`. Prefer Wan Apache-2.0 for owned I2V when a GPU + weight download is approved. Do not treat Ken Burns / static still assembly as AI motion.

### 5. Indian-language TTS

| Engine | Languages | Runs here? | Cost |
| --- | --- | --- | --- |
| AI4Bharat Indic Parler-TTS | 20 Indic + English | Needs ~2–4 GB weights + preferably GPU | Free self-host (Apache-2.0); **download needs approval** (~3.8 GB) |
| AI4Bharat Indic-TTS (FastPitch) | 13 Indic | Same | MIT code; ~1.4 GB/lang checkpoints; **approval** |
| Azure / Google Neural TTS | Many Indic | Cloud | Paid per character; free trial tiers exist |
| Piper / eSpeak | Limited Indic | If installed on PATH | Free; **not installed here**; quality not commercial Indic |

### 6. ASR / transcription

| Engine | Coverage | Runs here? | Cost |
| --- | --- | --- | --- |
| OpenAI Whisper / faster-whisper | Multilingual | CPU possible, slow; GPU preferred | Free self-host; **model download approval** |
| AI4Bharat IndicWhisper / IndicConformer | Indic-focused | GPU preferred | MIT; **approval** |
| OpenAI / Azure Speech APIs | Cloud | Remote | Paid usage |

### 7. Presenters / avatars

| Engine | Notes | Cost |
| --- | --- | --- |
| Runway `POST /v1/avatar_videos` | Avatar speaking from text or audio | Runway credits (account-specific) |
| MuseTalk + face models | Lip-sync component; needs GPU + weights | Free self-host; **approval** |

### 8. Automatic highlight discovery

Requires ASR (and ideally semantic scoring). Implementation: transcription → timed segments → score → feed existing `reel_collection` packager. **Not FFmpeg scene-cut alone** (that is conventional, already separate).

## Hosted provider setup

### A. fal.ai (recommended first video AI path)

- **Provider/models:** fal defaults — `minimax/h3-max-turbo/text-to-video` and `.../image-to-video`; configurable with `FAL_VIDEO_MODEL`; video-to-video routes still need an explicit suitable override/model-specific configuration.
- **Enables:** Text-to-Video, Image-to-Video, reference/V2V-class generation
- **Estimated cost:** MiniMax H3 Max Turbo is listed at $0.015/s (≈$0.075 per 5s); verify endpoint billing/settings. No in-app aggregate spending cap is implemented yet.
- **Required:** fal account + `FAL_KEY`; set `VIDEO_AI_PROVIDER=fal`, `VIDEO_AI_PROVIDER_APPROVED=true`, `VIDEO_AI_API_KEY=<FAL_KEY>`
- **Why local is insufficient:** this laptop has no CUDA VRAM for Wan-class models

### B. Runway Developer API (video + avatars)

- **Provider/models:** Runway Dev — `gen4_turbo` / `gen4.5`, Kling routes, `POST /v1/avatar_videos`
- **Enables:** I2V/T2V/V2V routes + AI presenters
- **Estimated cost:** gen4_turbo $0.05/s; gen4.5 $0.12/s; buy credits ($0.01/credit)
- **Required:** Runway Dev project + API key; `VIDEO_AI_PROVIDER=runway`, `VIDEO_AI_PROVIDER_APPROVED=true`, `RUNWAY_API_KEY` or `VIDEO_AI_API_KEY`
- **Why local is insufficient:** same hardware limits; avatars need their hosted pipeline

### C. Indic Parler-TTS weights (Indian TTS)

- **Model:** `ai4bharat/indic-parler-tts` (~3.8 GB, Apache-2.0)
- **Enables:** commercial-quality Indian-language synthesis
- **Cost:** download + CPU/GPU runtime (or ~$20–80/mo small GPU VM)
- **Required:** your OK to download weights; `SPEECH_PROVIDER=indic-parler`, `SPEECH_PROVIDER_APPROVED=true`, `INDIC_PARLER_HOME=...`
- **Why eSpeak/Piper alone are insufficient:** missing quality and Indic coverage for SaaS

### D. Whisper / IndicWhisper weights (ASR + highlights)

- **Models:** faster-whisper `small`/`medium` and/or IndicWhisper
- **Enables:** transcription, captions, automatic highlight discovery
- **Cost:** download (hundreds of MB–GBs) + CPU time, or cloud ASR per minute
- **Required:** `ASR_PROVIDER=whisper-cli` or `indic-whisper`, `ASR_PROVIDER_APPROVED=true`, model path
- **Why without ASR highlights fail:** semantic reel selection needs speech text/timings

## Env flags (all default off)

```text
VIDEO_AI_PROVIDER=fal|runway|wan21
VIDEO_AI_PROVIDER_APPROVED=true   # required before any network/weight generation
VIDEO_AI_API_KEY=...
FAL_KEY=...                       # alias for fal
RUNWAY_API_KEY=...
WAN21_HOME=...

SPEECH_PROVIDER=indic-parler|piper|espeak|azure
SPEECH_PROVIDER_APPROVED=true
INDIC_PARLER_HOME=...
PIPER_MODEL_PATH=...
AZURE_SPEECH_KEY=...
AZURE_SPEECH_REGION=...

ASR_PROVIDER=whisper-cli|indic-whisper|openai
ASR_PROVIDER_APPROVED=true
WHISPER_CLI_PATH=...
WHISPER_MODEL_PATH=...

PRESENTER_PROVIDER=runway-avatar|musetalk
PRESENTER_PROVIDER_APPROVED=true
```

Adapters refuse to open network sockets or spawn model downloads unless the matching `*_APPROVED=true` flag is set.
