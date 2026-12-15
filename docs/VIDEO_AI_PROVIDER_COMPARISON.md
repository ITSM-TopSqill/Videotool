# Video Module — AI provider technical comparison

Status: research + provider-independent plumbing. Durable `video_generation_jobs` and a discovery registry exist. **No weights were downloaded, no cloud APIs were activated, and no paid credentials were used.** Live `submit`/`getJob` remain refused until `VIDEO_AI_PROVIDER_APPROVED=true` and an approved worker run. Figures below come from public documentation as of the investigation date and must be re-checked before any purchase or install.

Host context for this machine: ~7.65 GiB RAM, Intel Iris Xe shared graphics (no CUDA / `nvidia-smi`), conventional FFmpeg assembly only. Local AI video/TTS/ASR is **not practical here** until hardware and approved installs exist.

## Summary matrix

| Capability | Leading free/local option | Cloud option (approval required) | Fit on this laptop | Integration effort |
| --- | --- | --- | --- | --- |
| Text-to-video | Wan2.1 T2V-1.3B | Runway Dev / Kling via Runway router | Not viable (needs discrete GPU VRAM) | High (PyTorch host + adapter) |
| Image-to-video | Wan2.1 I2V-14B (480P/720P variants) | Runway Gen-4.x / Kling | Not viable | High |
| Video-to-video / enhancement | Wan2.1 VACE / community ComfyUI workflows | Runway video-to-video / Kling edit models | Not viable locally | High |
| Indian-language TTS | AI4Bharat Indic-TTS (13 languages, MIT) | Cloud TTS vendors (not configured) | Possible on CPU but unmeasured; needs install approval | Medium–high |
| ASR / transcription | AI4Bharat IndicWhisper / IndicConformer (MIT) | Cloud ASR (not configured) | Whisper-class models need GPU for practical speed | Medium–high |
| Presenter / avatar | MuseTalk (lip-sync component) + separate face models | Paid avatar vendors (not configured) | Not installed; limited VRAM | High |
| Research / fact-check | None configured (`researchProviderStatus` returns unconfigured) | Would need approved search/citation API | Manual claims only today | Low once provider chosen |

## Local text-to-video and image-to-video

### Wan2.1 (Alibaba Wan-Video)

- **Modes:** T2V (`Wan2.1-T2V-1.3B`, `Wan2.1-T2V-14B`), I2V (`I2V-14B-480P`, `I2V-14B-720P`), first-last-frame and VACE variants for controlled edits.
- **Resolution / duration:** Official guidance centers on ~480P for 1.3B and 480P/720P for 14B; typical sample length ~5 s (81 frames @ 16 fps in public Diffusers notes).
- **Hardware:** T2V-1.3B reports ~8.19 GB peak VRAM for 480P on RTX 4090 (~4 minutes/generation without heavy optimization). 14B single-GPU rows in the official efficiency table are in the ~69 GB VRAM class with offload — not a consumer Iris Xe target.
- **API:** Local Python CLI / Diffusers; no in-app adapter today.
- **Licensing:** Check Hugging Face / ModelScope model cards and the [Wan2.1 repository](https://github.com/Wan-Video/Wan2.1/) before commercial use.
- **Cost:** Free compute only if self-hosted; large downloads and electricity; **do not download without approval**.
- **Integration effort:** High — CUDA PyTorch host, disk for weights, queue worker, output ingestion into `video_assets`.

### CogVideoX / Open-Sora class (alternatives)

- Similar pattern: GPU VRAM, multi-GB weights, short clips. Not installed. Prefer Wan2.1 as the documented local candidate already named in project docs; re-evaluate only with approval.

## Cloud video-generation providers

### Runway Developer API

- **Modes:** Current Dev docs emphasize Gen-4.x / router models (e.g. `gen4_turbo`, `gen4.5`, Kling-family routes). Older Gen-3 Alpha is deprecated on Runway’s own site.
- **Resolution / duration:** Model-specific; many turbo paths bill per second for short clips (commonly 5–10 s class historically). Confirm live docs before promising UI limits.
- **Requirements:** Paid Runway Dev account, API key, network egress, credit balance. Credits are sold (public docs historically ~$0.01/credit); e.g. `gen4_turbo` listed at 5 credits/second in [Runway pricing](https://docs.dev.runwayml.com/guides/pricing/).
- **Licensing / ToS:** Commercial use governed by Runway agreement; outputs subject to their content policy.
- **Integration effort:** Medium — map to existing `VideoGenerationProvider` interface (`submit` / `getJob` / `cancel` / `readOutput`), store provider job IDs, never run generation inside a web request.

### Other cloud vendors (Luma, Pika, Kling direct, etc.)

- Comparable short-clip generative APIs with per-second or per-job pricing. **None are configured.** Activation requires explicit approval and a signed-off adapter.

## Video-to-video and enhancement

| Option | What it actually does | Limits | Notes |
| --- | --- | --- | --- |
| Conventional FFmpeg (already in-app) | Trim, scale, captions, music, logo, freeze/loop | Not generative enhancement | Verified for HD/Full HD short assemblies on this host |
| Wan2.1 VACE | Controllable video edits when installed | GPU + weights | Not installed |
| Runway / Kling edit routes | Prompted restyle / edit of source video | Paid API, short outputs | Approval required |
| Upscale-only tools (e.g. Real-ESRGAN video pipelines) | Frame enhancement, not story generation | GPU preferred | Not installed; still not “AI video generation” |

## Indian-language text-to-speech

### AI4Bharat Indic-TTS

- **Name:** Indic-TTS (FastPitch + HiFi-GAN), [AI4Bharat/Indic-TTS](https://github.com/AI4Bharat/Indic-TTS/), MIT.
- **Languages:** Assamese, Bengali, Bodo, Gujarati, Hindi, Kannada, Malayalam, Manipuri, Marathi, Odia, Rajasthani, Tamil, Telugu (13).
- **Requirements:** Conda/PyTorch (docs reference CUDA 11.3 wheels), ffmpeg, model checkpoints per language.
- **Cost:** Free self-host; disk + CPU/GPU time.
- **Integration:** Medium–high — wrap as speech provider behind `speechProviderStatus()`, write WAV into workspace assets, mix via existing FFmpeg path. **Do not download weights without approval.**

### Other

- Coqui / Piper / eSpeak for English-first or limited Indic coverage — evaluate only if Indic-TTS cannot be approved.
- Cloud TTS (Google/Azure/AWS Polly Indic voices) — paid, not configured.

## Automatic speech recognition and transcription

| Provider | Coverage | License | Hardware | Integration |
| --- | --- | --- | --- | --- |
| AI4Bharat IndicWhisper (Vistaar) | 12 Indic languages (BN, GU, HI, KN, ML, MR, OR, PA, SA, TA, TE, UR) | MIT (per Vistaar docs) | GPU strongly preferred | Medium — Hugging Face `pipeline` or batch scripts; feed captions into `captionCues` |
| AI4Bharat IndicConformer | 22 official Indian languages | MIT | NeMo stack | Higher setup cost |
| OpenAI Whisper (base models) | Multilingual including some Indic | MIT model weights with usage caveats | CPU possible, slow | Already common; not installed here |

Automatic “highlight discovery” for reels is **not** implemented and must not be labeled as such. Manual ranges remain the product path.

## Presenter / avatar generation

| Option | Role | Hardware | Status |
| --- | --- | --- | --- |
| MuseTalk | Lip-sync given a talking-head video + audio | Consumer NVIDIA tested in upstream notes; not Iris Xe verified | Not installed |
| SadTalker / LivePortrait class | Image-driven talking head | GPU | Not installed |
| Cloud avatar APIs | Hosted presenters | Paid | Not configured |

Presenter UI toggles remain preference storage only until a verified provider is approved.

## Research / fact-checking providers

- In-app: `researchProviderStatus()` returns **unconfigured**. Claims must be `origin: "manual"` with human status/source URLs; provider-origin claims are rejected.
- Possible future providers (not activated): licensed news/search APIs with citation return payloads. Any automatic research must store provenance and never invent sources.

## Provider-independent integration already safe to ship

1. `VideoGenerationProvider` / `VideoProviderStatus` capability surfaces.
2. `speechProviderStatus`, `imageProviderStatus`, `researchProviderStatus` honest unconfigured messages.
3. Conventional FFmpeg renderer + durable worker queue.
4. Manual multi-reel packaging and research claim/scene links.
5. Capability gating via `FFMPEG_VERIFIED_MAX_DURATION_SECONDS`, `FFMPEG_ENABLE_4K`, `FFMPEG_VERIFIED_4K`.

## Approval gates before next AI work

1. User approval to download specific model weights or open a paid cloud account.
2. Hardware path: discrete NVIDIA GPU with sufficient VRAM (for Wan2.1 1.3B, plan ≥8 GB **dedicated** VRAM; this laptop does not qualify).
3. License review for redistribution and commercial output.
4. Adapter implementation + isolated worker jobs (never inside Next.js request handlers).
