# Video Studio — AI capability candidates (preparation only)

**Status:** Documentation and adapter scaffolding. **No capability below is Verified working for generative inference.**  
**Spend:** Not authorized. Do not download weights or call paid APIs without explicit approval.

Selected initial T2V/I2V backbone: **Wan-AI/Wan2.2-TI2V-5B** (Apache-2.0). Proposed host: **RunPod Secure L40** (48 GB VRAM / 94 GB RAM). A5000 refused.

| Capability | Candidate model(s) | Official source | License notes | Hardware (indicative) | I/O | Integration in repo | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Text-to-Video | Wan 2.2 TI2V-5B; optional CogVideoX / fal / Runway adapters | Hugging Face `Wan-AI/Wan2.2-TI2V-5B` | Apache-2.0 (review commercial use) | ≥24 GB VRAM + ≥48 GB host RAM preferred (L40) | text → MP4 clip | `features/ai-video` adapters + owned worker | **Blocked by approval** |
| Image-to-Video | Same Wan TI2V; fal I2V; Runway gen4_turbo | Same + provider docs | Per-provider | Same as T2V | image+prompt → MP4 | I2V option headers + prepare API | **Blocked by approval** |
| Video-to-Video | fal Kling edit; Runway V2V | Provider docs | Commercial ToS | Cloud GPU / API | video+prompt → video | V2V compose/parse | **Blocked by approval** |
| Neural enhancement | Real-ESRGAN / BasicVSR++ / RIFE (candidates) | Respective GitHub/HF | Mixed OSS — review each | Varies; often 8–24 GB | video → video | Conventional FFmpeg ≠ neural; catalog only | **Blocked by approval** |
| ASR highlight discovery | Whisper / IndicWhisper / OpenAI ASR | OpenAI / HF | Mixed | CPU/GPU or API | audio → cues → reels | `highlight-discovery.ts` gated by `ASR_PROVIDER_APPROVED` | **Blocked by approval** |
| Speech recognition | Same as ASR | Same | Same | Same | audio → text/cues | `features/ai-asr` | **Blocked by approval** |
| Text-to-speech | Piper / eSpeak / Parler / Azure Neural | Respective docs | Mixed | CPU or API | text → wav | `features/ai-speech` | **Blocked by approval** |
| Multilingual dubbing | TTS + optional voice conversion | Depends on stack | Mixed | Same as TTS + ASR | script+locale → audio | Prefs only; no live dub | **Blocked by approval** |
| Avatar generation | Runway presenter / MuseTalk candidates | Provider / HF | ToS / research licenses | High VRAM or API | portrait+audio → video | `features/ai-presenter` | **Blocked by approval** |
| Lip synchronization | MuseTalk / Wav2Lip-class candidates | HF/GitHub | Research licenses often restrict commercial | GPU | face+audio → video | Distinct from full avatar; gated | **Blocked by approval** |

## Honesty rules

1. Conventional FFmpeg (scale, trim, captions, still assembly) is never labeled as the capability above.
2. Pasted-transcript heuristic scoring is **transcript-based assistance**, not ASR and not automatic AI discovery.
3. Acceptance requires real inference outputs and measured files — see `infra/gpu/wan22-ti2v-a5000/scripts/acceptance-checklist.md`.
