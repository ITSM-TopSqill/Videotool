# Professional AI Integration Completion Plan

**Date:** 26 November 2026  
**Rule:** Wan 2.2 TI2V-5B is **one** video adapter — never a silent substitute for ASR, TTS, animation, avatar, or lip-sync.  
**Spend:** Plan only in this pass — no provisioning.

## Capability → recommendation

| Capability | Recommended | Docs | License / ToS | Cost class | Effort | Hardware | Limitations | Validation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T2V / I2V owned | Wan 2.2 TI2V-5B | HF / Wan2.2 GitHub | Apache-2.0 | GPU hours | Med | ≥24GB VRAM, ≥48GB RAM pref | ~720p, ~5s | In-app E2E + Q-* |
| T2V / I2V premium | Runway Gen-4/Turbo or Kling (fal) | Runway Dev / fal | Commercial API | $/sec | Low–Med | N/A | ToS, short clips | Ad/cinematic scorecards |
| V2V | Runway / Kling edit | Provider | API ToS | $/sec | Med | N/A | Not owned | Style transform fixtures |
| Ref-guided | I2V + IP-Adapter-class stills | HF | Mixed | GPU | High | 16–24GB+ | Consistency imperfect | Product lock tests |
| Multi-scene | Orchestration in engine | Internal | — | N× clip cost | High | — | Continuity hard | Continuity scorecard |
| Enhance / upscale | FFmpeg + optional Real-ESRGAN | OSS | Mixed | GPU | Med | 8–24GB | **≠ native 4K** | Label honesty |
| Stabilize / denoise | FFmpeg first; AI later | — | — | Low | Low | CPU | Limited | Probe before/after |
| TTS pro | ElevenLabs or Azure Neural | Vendor docs | Paid commercial | $/1k chars | Med | API | Clone consent | Native review |
| TTS budget | Piper / Kokoro | HF | Review voice terms | GPU/CPU | Med | Low | Locale gaps | Locale matrix |
| ASR | faster-whisper large-v3 | OpenAI Whisper MIT | MIT | GPU | Med | 2–10GB | — | WER sample |
| Diarization | pyannote | HF gated | CC-BY-4.0 weights | GPU | Med | +2–3GB | Attribution | Speaker swap test |
| Lip-sync | MuseTalk 1.5 | GitHub/HF | MIT + deps | GPU | High | ~4GB+ | QC artifacts | Sync scrub test |
| Avatar hosted | Runway avatar | Runway | API ToS | API | Med | N/A | Consent | Identity test |
| Music / SFX | Licensed library first | Vendor | Commercial license | Sub | Low | — | Gen music ToS risk | Spot check |
| Subtitles | ASR → existing SRT/VTT | Internal | — | — | Low | — | — | 95% accuracy |
| Highlights | ASR cues → reel packager | Internal | — | — | Med | ASR | Heuristic ≠ ASR | Clip usefulness |
| Research | Manual claims only | Internal | — | — | Low | — | No auto “facts” | Label audit |
| Scene understanding | Future vision model | TBD | TBD | API/GPU | High | — | Blocked today | Honesty stub |

## Integration order

1. In-app owned Wan (T2V/I2V) + approval flags.  
2. ASR + captions + podcasts/social.  
3. TTS narration for demos/docs/marketing.  
4. Hosted premium video for marketing/cinematic.  
5. MuseTalk/presenter with consent.  
6. Consistency adapters.  
7. Music licensing.  

## Repo touchpoints

`features/ai-video/adapters/*`, `capability-registry.ts`, `generation-jobs.ts`, `process-video-generation-job.ts`, `infra/gpu/wan22-ti2v-a5000`, `features/ai-speech`, `features/ai-asr`, `features/ai-presenter`.

## Validation rule

Every adapter: unit mocks **and** one live approved run with hashed artifact before VERIFIED WORKING.
