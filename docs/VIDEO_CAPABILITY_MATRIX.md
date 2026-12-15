# Video Studio authentic capability matrix

**Status:** Living audit. FFmpeg/conventional ≠ AI. MP4 existence ≠ professional quality.  
**Reference hardware:** Secure **A40** Wan 2.2 TI2V-5B pilot (preserved). **L40 is not a required milestone.**  
**Spend:** No new GPU/API spend without fresh explicit authorization.

| Capability | Actual model / path | Version / notes | Inputs | Output limits | License | Hardware | Verification | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Text-to-video | Wan 2.2 TI2V-5B via owned worker / adapters | Checkpoint `921dbaf3…` (A40 pilot) | Text prompt | Owned adapter ≤5s/clip first bar; pilot ~2s @ frame_num 49 | Apache-2.0 family — reconfirm card | A40 reference; ≥48 GB host RAM preferred for offload | Pilot T2V MP4 hashed; pro quality **not** verified; in-app E2E open | Implemented unverified / gated |
| Image-to-video | Wan 2.2 TI2V-5B | Same | Still + aligned prompt | ≤5s owned first bar | Same | Same | Pilot placeholder + care-session real-photo I2V hashed (`wan-a40-care-i2v`); pro quality / in-app E2E open | Implemented unverified / gated |
| Video-to-video | fal/Runway adapters (optional) | Adapter-coded | Clip + prompt | Provider-dependent | Provider ToS | Cloud or future owned | No live transform verified | Configured unapproved / not configured |
| Animation | No dedicated animation backend | — | Style/character refs | — | TBD | High VRAM TBD | **DEFERRED** from eight-category pro completion; **not** claimed via Wan photoreal | Deferred |
| Character consistency | Planning only + future IP-Adapter-class | — | Refs | — | TBD | TBD | Planner tracks characters; no verified lock | In development |
| Product consistency | Conventional storyboard + future I2V | — | Product stills | — | — | — | Conventional product scenes verified; AI animation open | Partial |
| Speech / dialogue | TTS adapters (Azure/Indic/Piper) | Gated | Text | Adapter limits | Adapter | API/CPU | No live synthesis verified | Blocked approval |
| ASR / subtitles | Whisper / IndicWhisper adapters; FFmpeg captions | Gated | Audio | — | Adapter | API/CPU | Manual captions OK; ASR open | Partial / blocked |
| TTS / voice selection | Same as speech | Gated | Text + voice id | — | Adapter | API/CPU | Not verified | Blocked approval |
| Dubbing / translation | Not implemented as product path | — | — | — | — | — | Locale matrix tracked only | Not started |
| Lip-sync | MuseTalk / Runway avatar paths | Gated | Portrait + audio | — | Adapter | High VRAM / API | Not verified | Blocked approval |
| Avatars / presenters | Runway avatar / MuseTalk | Gated | Script / portrait | — | Adapter | API / high VRAM | Not verified | Blocked approval |
| Enhancement / upscale | FFmpeg conventional; AI upscalers future | FFmpeg path | Clip | Source-bound | FFmpeg redistrib review | CPU | Conventional enhance probed | Conventional verified; AI open |
| Frame interpolation | FFmpeg minterpolate option | Conventional | Clip | — | FFmpeg | CPU | Partial conventional | Implemented unverified |
| Highlight detection | Heuristic transcript + ASR-gated pipeline | — | Long video / cues | — | — | ASR when approved | Manual ranges verified | Partial |
| Long-video processing | Reel packager + FFmpeg | Conventional | Long MP4 | — | — | CPU | Manual/transcript-assisted | Partial |
| Media understanding | Metadata + manual only | — | Library assets | — | — | n/a | `automatedVisionAvailable: false` | Honest stub |
| Prompt enhancement | Deterministic drafter | — | Prompt + media kit | Drafts only | — | n/a | No paid LLM; editable versions | Implemented unverified |

Selection rule: engines chosen by **real** availability, license, hardware, and cost — never fake inference.
