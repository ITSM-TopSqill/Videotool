# Universal AI Studio: Complete Product Requirement Checklist

This is the cumulative acceptance checklist for [PRODUCT_VISION.md](./PRODUCT_VISION.md), [PERMANENT_PRODUCT_DIRECTIVE.md](./PERMANENT_PRODUCT_DIRECTIVE.md), [ROADMAP.md](./ROADMAP.md), [MULTIMODAL_CREATION_REQUIREMENTS.md](./MULTIMODAL_CREATION_REQUIREMENTS.md), [docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md](./docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md), and the user's permanent delivery requirements. Requirements remain listed even when a provider, credential, hardware limit, or approval is missing. Scope is never reduced to fit the current laptop.

**Status key:** Not started · In development · Implemented but unverified · Verified working · Blocked by hardware, external dependency or approval.

Status snapshot: 25 November 2026. “Verified working” means supported by current implementation and test evidence; it does not imply full commercial launch acceptance or commercial AI parity. Conventional media processing must never be labeled as AI generation.

**Mode completion rule:** each Video Studio mode is tracked across dimensions **A–G** (UI, backend/DB, conventional processing, AI model integration, successful AI inference, quality validation, editing/export). A mode is **not fully complete** when only A/B/C/G work. Live matrix: `getVideoModeCompletionMatrix()` / `/video-ai/status` → `modeCompletion`. Open generative limitations stay listed as open requirements, never accepted as final.

## Permanent ownership and technology independence

- [x] Verified working — **Permanent Product Directive** published: [PERMANENT_PRODUCT_DIRECTIVE.md](./PERMANENT_PRODUCT_DIRECTIVE.md). Ownership, independence, full module scope, Video-first priority, GCP deferral, and approval gates are recorded as permanent requirements.
- [x] Verified working — **Independent AI platform roadmap** published: [docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md](./docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md) (UVE/UIE/UAE/ULE, work-classification matrix, Phases A–F). Complements video research in [docs/ADVANCED_VIDEO_AI_RESEARCH.md](./docs/ADVANCED_VIDEO_AI_RESEARCH.md).
- [x] Verified working — Video AI uses a **replaceable provider registry** (`features/ai-video/provider-registry.ts`) with approval-gated adapters (fal / Runway / Wan21). Product APIs and jobs do not hard-require a paid provider. Live AI MP4s remain unproven.
- [ ] In development — **Platform-wide capability / model registry** generalizing the video pattern across image, speech, ASR, presenter, and text backends with identical replaceability and honest status reporting.
- [ ] Not started — **Owned Universal Intelligence Layer** (shared planners, agents, routers, cost governor) spanning studios without depending on any single external API.
- [ ] Not started — **Cross-domain evaluation harness** with golden prompts/assets and published automated + human scores before any commercial parity claims.
- [ ] Not started — **Proprietary model development program** (fine-tunes then training) for video/image/speech/language where economically feasible — after bootstrap open weights and eval baselines exist.
- [x] Verified working — **Browser-first / remote-inference architecture docs + portable GPU layer:** customers never need local GPUs; `infra/gpu` adapters (RunPod primary, GCP stub), owned inference worker client, Wan 2.2 TI2V-5B A5000 package, `/video-ai/status` exposes `gpuInfrastructure` + `ownedInferenceWorker`. **No rental or downloads performed.**
- [x] Verified working — **A5000 deployment package prepared locally:** `infra/gpu/wan22-ti2v-a5000` (Dockerfile, compose, worker stub refusing inference without weights+approval, cost estimate, acceptance checklist). `tests/gpu-infra.test.ts` covers refuse-without-spend behavior.
- [x] Verified working — **First owned Wan 2.2 TI2V-5B experiment** on RunPod Secure Cloud (**A40** @ $0.59/hr; L40 was `NONE`). ≤$8 hard cap. Pod `n9sw7hb8prrds8` terminated. Evidence: `.local-media/video-acceptance/wan-a40-t2v.mp4`, `wan-a40-i2v.mp4`, `wan-a40-pilot-SUCCESS.json`, `wan-a40-pilot-AUDIT.json`. Spend ≈ **$0.34**. A5000 still blocked. **Professional quality NOT verified** (see `docs/VIDEO_AI_QUALITY_ACCEPTANCE.md`).
- [x] Implemented but unverified — **Owned Wan worker ↔ Video Studio path**: `features/ai-video/adapters/owned-wan-worker.ts`, authenticated upload/output routes on the worker, generation job `ownerId`, cancel/lease/idempotency/usage settle. Independent code verification PASS with noted gaps (live E2E open; progress heuristic). **no unpaid GPU rental**.
- [x] Verified working — **Independent re-verification of A40 pilot evidence** (hashes match AUDIT/SUCCESS; pods=0; volumes=0; balance ≈ $9.66; spend ≈ $0.34). Record: `.local-media/video-acceptance/wan-a40-pilot-INDEPENDENT-VERIFY.json`. Professional quality still **not** verified.
- [x] In development — **Multi-purpose production categories (9) + intelligent production planner** inside Video Studio (`production-categories.ts`, `production-planner.ts`, `/video-projects/production-plan`, UI production-type panel). Planner produces editable brief/script/storyboard; does not authorize spend.
- [x] In development — **Shared Video Production Engine (Stage 1)** — `production-engine.ts` + `category-workflows.ts` + plan `docs/VIDEO_NINE_CATEGORY_IMPLEMENTATION_PLAN.md`. Nine workflow specs (brief/script/storyboard/scenes/audio/visual/modes/routing/export/acceptance/status). None Verified Working yet. No GPU in Stage 1.
- [x] In development — **Eight-category professional completion roadmap (audit)** — Animation **DEFERRED**. Docs: `VIDEO_EIGHT_CATEGORY_PROFESSIONAL_COMPLETION_ROADMAP.md`, feature gap register, acceptance matrix, editor/AI/QA/readiness plans. No spend. No category QUALITY VERIFIED.
- [x] In development — **Central multi-engine capability registry** (`features/ai-video/capability-registry.ts`) covering T2V/I2V/V2V/animation/avatar/TTS/ASR/lip-sync/dubbing/translation/enhancement/highlights/research with honest availability; exposes production engine + category workflow statuses.
- [x] Implemented but unverified — **GPU hosting plan prepared** (`docs/VIDEO_GPU_HOSTING_PLAN.md`) — estimates only; **no provision**.
- [x] In development — **Internationalization matrix** (`docs/VIDEO_I18N_MATRIX.md`) — locales tracked; native-speaker quality not claimed.
- [ ] Blocked by hardware, external dependency or approval — Self-hosted generative backbones beyond the first experiment (larger Wan variants, image checkpoints, Indic TTS/ASR weights) on approved GPU hosts; laptop (~8 GiB RAM, Iris Xe, no CUDA) is not an inference host.
- [x] Verified working — **Video-only phase recorded** (`docs/VIDEO_ONLY_PHASE.md`): non-video studios on hold (code preserved). **A40 is reference hardware; L40 is not a required milestone.**
- [x] In development — **Category-specific planner templates** for all nine production types (`production-scene-templates.ts`) with fixture audit tests.
- [x] In development — **Authentic capability matrix + workflow gap inventory** (`docs/VIDEO_CAPABILITY_MATRIX.md`, `docs/VIDEO_WORKFLOW_GAP_INVENTORY.md`).
- [x] Implemented but unverified — **No-cost owned-worker integration tests** (auth, owner headers, cancel, download, registry preference) in `tests/owned-worker-integration-nocost.test.ts`.
- [x] Implemented but unverified — **Media Library → production kit**: multi-select, sort, upload-into-kit, remove, thumbs, roles, scene assignment, prompt versions, quality preference on existing `/assets` (no duplicate storage). Save rejects foreign kit asset IDs.
- [x] Implemented but unverified — **Honest media understanding** (`media-analyze`) + **prompt enhancement** (`prompt-enhance`) + media-aware planner. Templates labeled not AI; optional local Ollama only; automated vision **not** available; no spend.
- [x] Implemented but unverified — **Quality recommendations** with native / intermediate / upscale / final-export layers (A40 Wan 704×1280 reference). Aspect helpers cover 16:9 / 9:16 / 1:1 / 4:5 / 3:2.
- [x] Verified working — **Video blocker register** published: [docs/VIDEO_BLOCKER_REGISTER.md](./docs/VIDEO_BLOCKER_REGISTER.md).
- [x] Verified working — **$25 lifetime A40 spend guard** (`infra/gpu/a40-validation-preflight.ts`) + spend ledger. No auto top-up; L40 auto-fallback forbidden.
- [x] Implemented but unverified — **Scene regeneration request path** (scene-index metadata, duration clamp to provider max, conventional-only honesty).
- [ ] Blocked by prepaid / remaining capability gap — **Full generative Video Module complete** (all AI modalities + professional quality). See [docs/VIDEO_MODULE_FUNDING_REQUIREMENT.md](./docs/VIDEO_MODULE_FUNDING_REQUIREMENT.md) and [docs/VIDEO_MODULE_COMPLETION_STATUS.md](./docs/VIDEO_MODULE_COMPLETION_STATUS.md). Bounded A40 Wan T2V/I2V still needs a supervised paid session (preflight PASS; Pod not left running).
- [ ] Requires additional authorization — Vision/LLM analyzers, ASR/TTS/avatar/animation stacks beyond the $25 envelope. **Not L40-mandatory.**

## Universal core and workspace

- [x] Verified working — Registration/login foundation, organizations, multiple workspaces, membership roles, onboarding, and tenant-scoped PostgreSQL/RLS access.
- [x] Verified working — General Business and Custom Industry onboarding without requiring an industry pack.
- [ ] In development — Legacy dashboard project flow, safe localStorage import, and workspace-backed project management as one coherent customer journey; retain all existing behavior.
- [ ] Not started — Versioned, optional industry-pack catalog/contract and customer pack configuration.
- [ ] Not started — Automated pack-independence checks proving universal flows work with no pack and after a pack is disabled.
- [ ] Not started — Organization invitations, full team administration, granular role permissions, and access audit UI.

## Shared assets and cross-studio reuse

- [x] Verified working — Private workspace images, video/audio source uploads, workspace authorization, content delivery, and tenant-isolation tests.
- [x] Verified working — Asset metadata, categories/tags, search/filter, workspace-only hash deduplication, version history, replacement, archive/restore, usage references, and reference-aware deletion safeguards.
- [x] Implemented but unverified — Durable storage journal and lifecycle retry/recovery paths; production crash/failure guarantees still require the exact failure matrix and deployment verification.
- [ ] In development — Shared asset selection/reuse across Creative, Brochure, Presentation, Video, and Content as a consistent end-to-end experience.
- [ ] Implemented but unverified — PDF/DOCX/PPTX secure private uploads and download-only handling; package/parser limitations and visual preview behavior require ongoing verification.
- [ ] Implemented but unverified — Bounded DOCX-only text extraction into editable brochure pages, with workspace source linking and deletion protection; actual DOCX file and PostgreSQL tests pass, but browser journey remains unverified. PDF and PPTX text extraction are still Not started and remain explicitly unsupported.
- [ ] Not started — Uploaded font and user-template support; keep unavailable until licensing, parsing, and security controls are implemented.

## Creative Studio

- [x] Implemented but unverified — Editable workspace creative, brand controls, shared image/logo references, saved styles/templates, layout variations, private PNG export, persistence, and layer positioning/sizing/order.
- [x] Implemented but unverified — Text-to-Image, Image-to-Image, Reference-to-Design, Product-image-to-marketing, and Creative-to-Creative job/input pathways, with workspace source checks and honest unsupported-provider states.
- [ ] Blocked by hardware, external dependency or approval — Real Text-to-Image and image transformation generation; no actual local model is configured and no paid provider is approved. Required: an approved, operational model with commercial-use rights, image/reference capability, allowed data handling, and cost limits.
- [ ] Implemented but unverified — Direct pointer dragging for image/text/logo layers, alongside persisted position/size/crop controls; browser interaction, alignment guides, spacing, responsive editor QA, and agency-quality visual review remain outstanding.
- [ ] Implemented but unverified — PNG dimensions and layer-to-export parity; full visual review in the actual browser remains outstanding.

## Brochure and Pamphlet Studio

- [ ] In development — Multi-page editable text/image/template brochure documents, workspace brands/assets, persistence, duplication, and PDF/DOCX exports exist as a foundation; complete polished workflow and quality acceptance remain open.
- [ ] Implemented but unverified — Upload or select a validated DOCX, extract bounded plain text into editable brochure pages, persist the document, retain the source file usage, and block cross-workspace access/deletion while referenced. PDF/PPTX document import and existing-brochure redesign are still Not started.
- [ ] Implemented but unverified — Page ordering, duplication, built-in document templates, and shared brand/image use are implemented; print configuration for A4/A5/Letter/landscape/custom dimensions, margins/bleed, explicit pamphlet templates, browser interaction, and print-readiness validation remain open.
- [ ] Implemented but unverified — Real PDF/DOCX brochure export files are generated and structurally tested; rendered page-by-page visual, typography, image crop, and print review remains outstanding.
- [ ] Not started — Actual provider-backed AI brochure generation; template composition must remain clearly distinct from AI generation.

## Presentation Studio

- [ ] In development — Editable slide document model, shared image/brand use, persistence, and PPTX export foundation.
- [ ] Not started — Text-to-presentation, document-to-presentation, and image-to-presentation end-to-end input workflows.
- [ ] Not started — Existing PPTX import/redesign with safe parsing and independently editable slide elements.
- [ ] Not started — Professional slide editing, theme/layout controls, reorder/duplicate, chart/table editing, and source relationships.
- [ ] Implemented but unverified — PPTX contains separate editable text, image, and shape elements in file-structure tests; compatible-app rendering, editability, and visual quality review remain open.

## Video Studio

- [x] Implemented but unverified — **Phase A premium Video Studio shell:** creative `vs-*` design system (`app/video-studio.css`), left tool rail, preview canvas, multi-track timeline (zoom/playhead/ruler), right inspector, top project toolbar, mode-aware workspace panels. Spec: [docs/VIDEO_STUDIO_FEATURE_SPEC.md](./docs/VIDEO_STUDIO_FEATURE_SPEC.md). Browser visual/a11y QA of the new shell remains open.
- [x] Implemented but unverified — **Phase B timeline/storyboard UX extensions:** inspector drag-reorder for scenes, timeline zoom, clickable playhead/ruler on the multi-track strip (editing helpers for split/merge/undo already verified separately).
- [x] Implemented but unverified — **Phase J preflight QA module:** `runProjectQualityCheck` reports missing media/audio/subtitle/timing/export/AI-honesty findings; Export panel surfaces the report; unit coverage in `tests/video-project-quality.test.ts`. Does not score generative AI or lip-sync.
- [x] Implemented but unverified — **Heuristic pasted-transcript highlight scoring** (`parseTranscriptCuesFromText` + `scoreHighlightsFromTranscript`) wired in long-video mode. Explicitly **not ASR** and **not** automatic AI discovery; ASR remains approval-gated.
- [x] Verified working — Workspace video brief persistence, tenant authorization, worker queue records, and duration validation from 10 seconds to 30 minutes. The maximum duration is a validated target, not proof that 30-minute generation/export is available.
- [x] Verified working — Each saved brief, script, storyboard, setting, and workspace-media reference is captured in immutable, workspace-scoped video-project versions. Restoring a snapshot creates a new version; historical media usage is retained until project history is deleted. PostgreSQL tests cover restore, concurrent saves, cross-organization denial, and history-reference cleanup.
- [x] Verified working — The customer-facing screen lists and persists all nine cumulative modes, retaining every original mode and adding Image Sequence-to-Video. Tests assert the complete inventory and separation of AI generation from FFmpeg assembly.
- [x] Verified working — **A–G completion matrix covers all nine modes**, including `product-image-marketing-video` (previously omitted). `tests/video-mode-completion.test.ts` asserts matrix length equals `VIDEO_CREATION_MODES`.
- [x] Verified working — **Mode inventory consistency automation** across `VIDEO_CREATION_MODES`, `mode-completion.ts`, feature spec, checklist, and UI (`tests/video-mode-consistency.test.ts`).
- [x] Implemented but unverified — **Autosave** for saved projects (2.5s debounce) with status pill; draft projects still require manual Save.
- [x] Implemented but unverified — **Browser shell evidence** (desktop + 390px mobile screenshots) confirming `vs-*` shell and all nine mode cards; full interactive save/export E2E still open.
- [x] Verified working (docs) — **AI capability candidates** catalogued in `docs/VIDEO_AI_CAPABILITY_CANDIDATES.md` without claiming inference.
- [x] Implemented but unverified — **L40 operations runbook** (`infra/gpu/wan22-ti2v-a5000/scripts/L40_OPERATIONS.md`) for download/startup/shutdown/acceptance — not executed; no spend.
- [x] Verified working — **Text-to-Video A/B/C/G (conventional fallback preserved):** brief/script → text-to-video-prepare → text-card PNGs → edit → FFmpeg MP4. Evidence: `tests/text-to-video.test.ts`, `.local-media/video-acceptance/text-to-video-latest.mp4`. Fallback production method — not final generative AI.
- [x] Implemented but unverified — **Text-to-Video D (AI integration):** T2V option compose/parse; fal/Runway/Wan adapters; Wan inference **plan** writer (no generate.py launch); independent model catalog. Weights not loaded.
- [x] Verified working — **Text-to-Video E (successful AI inference):** genuine Wan TI2V-5B MP4 `wan-a40-t2v.mp4` (H.264 704×1280, ~2s, sha256 in SUCCESS json).
- [ ] Implemented but unverified — **Text-to-Video F (quality):** conventional H.264 probed; generative quality unvalidated.
- [x] Verified working — **Image-to-Video conventional creation workflow:** image library multi-select (up to 8), prompt/negative prompt/motion/camera/subject-preservation/consistency, `POST .../image-to-video-prepare`, storyboard + FFmpeg export. Explicitly **not** Ken Burns-as-AI. Evidence: `tests/image-to-video.test.ts` + `.local-media/video-acceptance/image-to-video-latest.mp4` (H.264 720×1280, ~6s). AI model candidates documented in `listImageToVideoAiModelCandidates()` (Wan/CogVideoX/fal/Runway) with license/VRAM notes — **no weights downloaded**.
- [x] Verified working — **Image-to-Video generative AI motion:** genuine Wan TI2V-5B I2V `wan-a40-i2v.mp4` from still (not Ken Burns); probed H.264 704×1280.
- [x] Verified working — **Video-to-Video conventional prepare UX:** `buildVideoToVideoScenes` + Studio panel (source clip, trim, duration, source audio, restyle notes) for reframe/caption/export path. Prior clip-trim MP4 evidence still applies.
- [ ] Blocked by hardware, external dependency or approval — **Video-to-Video generative AI restyle:** fal Kling edit + Runway V2V adapters exist. **No live generative restyle run.**
- [x] Verified working — **Clip-to-Video conventional path:** scene ordering/timing, clip start/end trim, short-clip policies (loop/freeze/error), optional source audio, dedicated builder `buildClipToVideoScenes` + Studio UI, and actual MP4 evidence for a two-second source start offset into a generated clip joined with an image scene.
- [x] Verified working — **Video enhancement C (conventional FFmpeg):** `enhanceVideoWithConventionalFfmpeg` (lanczos scale, hqdn3d denoise, optional minterpolate) + `POST .../enhance-conventional` + UI. Evidence: `tests/video-mode-completion.test.ts`, `.local-media/video-acceptance/video-enhancement-conventional-latest.mp4`. **Not AI.**
- [x] Implemented but unverified — **Video enhancement D:** AI upscale/interp catalog entries (Real-ESRGAN-class, RIFE-class) + provider enhancement routes. No weights downloaded.
- [ ] Blocked by hardware, external dependency or approval — **Video enhancement E (AI inference):** neural restore/upscale/interpolate not executed.
- [x] Verified working — **A–G completion matrix + model catalog API:** `/video-ai/status` returns `modeCompletion`, `openLimitations`, `independentModelCatalog`. No mode reports `fullyComplete: true`.
- [x] Verified working — **Long-video-to-short-reels conventional multi-reel packaging:** manual highlight ranges build scenes and a reel collection (create/edit/reorder/delete, per-reel timing/aspect/title/captions/branding). Separate `reel_id` export jobs, pack progress, cancel/retry, and source-asset references are implemented and exercised in unit + signed-in walkthrough evidence.
- [ ] Blocked by hardware, external dependency or approval — **Automatic highlight discovery and reel creation (mandatory core):** ASR→cue scoring→`reel_collection` pipeline implemented (`highlight-discovery.ts`). Unit-tested scoring from transcript cues. **Live discovery blocked until ASR_PROVIDER_APPROVED + transcription succeeds.** Manual ranges remain available.
- [x] Verified working — **Presentation-to-Video conventional path:** PPTX import extracts ordered embedded PNG/JPEG/WebP stills into timed scenes with slide text as narration draft; skipped text-only/vector slides are reported with honest reasons (no LibreOffice rasterization). Unit coverage includes mixed raster+text-only packages. AI narration/motion remains blocked. Browser import journey remains open as a separate walkthrough.
- [x] Verified working — **Product-image-to-Marketing-Video conventional storyboard:** workspace product photos build still scenes with product name, value proposition, CTA captions, fade transitions, and branding hooks via `buildProductImageMarketingScenes`. Actual FFmpeg export uses the same local renderer as image-sequence. AI product animation remains blocked.
- [x] Verified working — **Image Sequence-to-Video conventional assembly:** ordered stills → timed scenes → real MP4. Dedicated builder `buildImageSequenceScenes` + Video Studio UI (select images, seconds/frame, build scenes). Prior evidence: two-image 10s MP4 with titles/captions/branding/fade/voice; new unit coverage in `tests/text-to-video.test.ts`. Does not generate motion between images.
- [x] Verified working — Full conventional workflow checkpoints: human brief/script/storyboard, structured research claims with scene links and manual origin (provider origin blocked unless configured), user media (image/clip/audio/music/logo), caption cues, worker export, preview/download, version restore, and asset protection. Signed-in browser UI covered register→onboard→Video Studio→brief fill→MP4 preview; remaining save/upload/export/restore/isolation steps verified via authenticated session APIs against the same local stack (`scripts/video-signed-in-walkthrough.mjs`). Automated research/fact-check and AI visuals remain unavailable.
- [ ] Blocked by hardware, external dependency or approval — Automatic research/fact-checking requires a configured research provider; the app never invents sources.
- [x] Verified working — Scene-specific human-recorded voice tracks can be selected from the private workspace library, validated as audio, referenced transactionally, aligned to the scene start, trimmed at the scene boundary, and mixed. The real MP4 test detected both the recorded voice's 440 Hz tone and the source clip's 880 Hz tone in the encoded AAC mix, then detected silence at the five-second scene boundary. This is user audio, not speech synthesis.
- [x] Verified working — Workspace image logo selection overlays in a conventional Full HD render with music; asset-usage references protect selected scene images, audio, music, and logos from accidental deletion; project removal clears its video usage records.
- [ ] Blocked by hardware, external dependency or approval — **Indian-language TTS (mandatory core):** replaceable adapters for Azure Neural TTS (live HTTP when approved), Indic Parler-TTS home, and Piper. Preferences UI retained. **No synthesis output verified** — needs SPEECH_PROVIDER_APPROVED + key/weights (Indic Parler ~3.8 GB download approval). Recorded voice mixing remains verified separately.
- [ ] Blocked by hardware, external dependency or approval — **ASR / transcription (mandatory core):** adapters for OpenAI Whisper API, Whisper CLI, IndicWhisper. **No transcription verified** — needs ASR_PROVIDER_APPROVED + model/API.
- [ ] Blocked by hardware, external dependency or approval — **AI presenters / avatars (mandatory core):** Runway `avatar_videos` adapter + MuseTalk home adapter. **No avatar video verified** — needs PRESENTER_PROVIDER_APPROVED (+ Runway credits or MuseTalk weights).
- [x] Verified working — HD portrait (720×1280) and Full HD landscape (1920×1080) conventional renders are covered by actual-file tests with H.264/AAC. Progressive probes also produced successful HD still assemblies at 15/30/60s and a short 2s 4K still (3840×2160) on this host; evidence in `.local-media/video-acceptance/capability-probe-latest.json`.
- [ ] Implemented but unverified — Routine 4K production exports and 30-minute exports are capability-gated: advertised resolutions exclude 4K unless `FFMPEG_ENABLE_4K=true` and `FFMPEG_VERIFIED_4K=true`; verified max duration defaults to 120s on hosts under 12 GiB RAM (`FFMPEG_VERIFIED_MAX_DURATION_SECONDS`). Do not raise gates without inspecting a successful long/complex MP4. Recommended hardware for reliable long/4K work: ≥16 GiB RAM, discrete GPU optional for AI only, ample free disk.
- [x] Verified working — Conventional delivery presets (IG/TikTok portrait, YouTube Shorts/landscape, LinkedIn square, 4:5 feed) apply aspect/resolution/suggested duration only; they do not publish. SRT/WebVTT caption packages download from caption cues/narration.
- [ ] Blocked by hardware, external dependency or approval — Hardware: ~7.65 GiB RAM, Iris Xe, no CUDA — local Wan-class video is not practical. Commercial path is remote fal/Runway (see approval section in `docs/VIDEO_AI_ENGINES.md`). No paid service or model weights activated without your OK.
- [x] Verified working — Durable `video_generation_jobs`, replaceable fal/Runway/Wan21 adapters, approval gates, usage reservation, cancel/retry, and `npm run video:ai-worker` claim/process path. Adapter HTTP contracts unit-tested (submit refused without approval; approved Runway/fal request shaping verified with mock fetch). **Not** verified: any real provider-generated MP4.
- [x] Verified working — Conventional professional editing helpers: scene split/merge, client undo/redo, multi-track timeline (mute/volume/overlay/zoom + finished xfade duration), music waveform scrub, music/overlay keyframes (preview≡FFmpeg), dissolve/wipe transitions, kit→scenes + caption seed, playhead snap, workspace brand-kit apply, SRT/WebVTT export. Not a full NLE (no multi-layer video stacks / bezier curves). Export probe Layers A/B/C; care Wan samples have sample-scoped Layer C approve only — **no category QUALITY VERIFIED**.
- [x] Verified working — The background renderer worker claims a queued workspace job, assembles saved scene/voice assets with local FFmpeg, persists a private EXPORT MP4 in the shared library, and covers cancel/retry/failure recovery in `tests/video-worker-export.test.ts` (skips only when FFmpeg/ffprobe are absent). AI video generation remains separately blocked.
- [x] Verified working — Actual-file acceptance covers H.264/AAC decoding, HD/Full HD exports, music+logo, clip trim, caption cues, worker cancel/retry/failure, signed-in export download (294,822-byte walkthrough MP4, 12.000s 720×1280), and browser navigation to the authenticated `video/mp4` content URL. 30-minute exports and routine multi-scene 4K remain gated (see capability gates above).
- [x] Verified working — Engine research + SaaS recommendation in `docs/VIDEO_AI_ENGINES.md` (and prior comparison doc). Capability status API `/video-ai/status` reports video/speech/ASR/presenter/highlight readiness without claiming unverified success.
- [x] Verified working — **Advanced independent Video AI research package:** `docs/ADVANCED_VIDEO_AI_RESEARCH.md` benchmarks Veo / Sora (historical) / Runway / Kling / Firefly as capability references (not required providers); documents open-weight licensing candidates (Wan Apache-2.0 primary), owned Universal Video Engine architecture, quality benchmarks, hardware needs, and Phases 0–6 roadmap. No claim of commercial parity; no weights downloaded; no paid APIs activated.
- [ ] Not started — **Owned generative backbone (Universal Video Engine Phase 2+):** self-hosted Wan/CogVideoX (or approved successor) producing inspected T2V/I2V MP4s under our orchestration without requiring closed APIs.
- [ ] Not started — **Owned consistency / Element system:** character–product–location reference packs with measured cross-shot identity metrics.
- [ ] Not started — **Owned multi-shot / long-form planner + QA harness:** automatic shot plans, temporal continuity controller, and published benchmark scores vs golden prompts.

## Content Studio and Template Studio

- [x] Verified working — Workspace content-draft create/edit/list/delete, linked same-workspace projects/brands, and provider-neutral persistence with tenant tests.
- [ ] Implemented but unverified — Text-provider adapter workflow; no operational provider is configured for customer generation. The deterministic development demo is not AI and is blocked in production.
- [ ] Not started — Complete multilingual social/blog/article/campaign generation with platform variants, hashtags, CTAs, factual safeguards, and verified provider capability selection.
- [ ] Implemented but unverified — Built-in and workspace-saved reusable templates, search/categories, brand integration, duplication, and Creative/Design reuse; full cross-studio reuse and visual review remain open.
- [ ] Not started — Template metadata for supported formats, editable elements, dimensions, required assets, and safe user-template upload.

## Calendar, campaigns, publishing, analytics, and connectors

- [ ] Not started — Campaign CRUD, goals, campaign-to-content association, member workflows, approval states, and schedule planning.
- [ ] Not started — Daily/monthly content calendar with draft, review, approved, scheduled, published, and failed states.
- [ ] Not started — Official social OAuth/account connections for YouTube, Instagram, Facebook, LinkedIn, and Threads.
- [ ] Blocked by hardware, external dependency or approval — Real publishing and analytics for each platform until official API access, account eligibility, required credentials/scopes, policy review, and approval are available; implement adapters and safe status/retry behavior before claiming support.
- [ ] Not started — Idempotent scheduling/publishing, duplicate prevention, expired-token recovery, safe retries, and publishing failure recovery.
- [ ] Not started — Verified performance analytics and recommendations based only on authorized, measured platform data.
- [ ] Not started — Optional CRM/lead-generation/business connectors, including API/webhooks, mapping, retries, disconnect, and manual/automated content entry. No CRM is mandatory.

## Commercial SaaS and operations

- [ ] Not started — Subscription plans, checkout, invoices, payment webhooks, cancellation, and billing administration; no real-money billing without explicit approval.
- [ ] Implemented but unverified — Video-scoped usage ledger (`video_usage_events`) reserves units for conventional renders and AI generation requests; worker settles on FFmpeg success and refunds/cancels reserved units on terminal failure/cancel; generation cancel adjusts reserved units. Full workspace credit balances, hard spend caps, provider invoices, and payment processing remain not started.
- [ ] Not started — Customer data export, retention controls, account/tenant deletion, tombstone replay, and tested backup restore/runbooks.
- [ ] Not started — Production operations UI, audit/security events, monitoring, alerting, rate limits, and support administration.
- [ ] Not started — Google Cloud Storage, Cloud SQL connection/deployment, Cloud Tasks/Cloud Run worker adapters, Secret Manager, and production health/readiness integration. No cloud resources are active.
- [ ] Not started — Production email delivery, domain setup, deployment, penetration/security review, accessibility acceptance, and launch runbooks.
- [ ] Implemented but unverified — Provider-neutral local storage/queue/provider boundaries; Google Cloud deployment compatibility still needs adapter and production integration tests.

## Acceptance and verification

- [ ] In development — Automated workflow tests for each studio from input through persistence/editing to actual output; current verified output coverage is strongest for PNG/PDF/DOCX/PPTX structure, not complete customer journeys.
- [ ] In development — Tenant-isolation coverage for existing workspace services; expand it to every new feature and worker/API path.
- [ ] Not started — Browser-based desktop/mobile end-to-end acceptance suite when local browser/server connectivity is available.
- [ ] Not started — Manual visual review checklist completion for commercial brochure, pamphlet, presentation, creative, and video exports in compatible viewers.
- [ ] In development — Full product release gate: every item above is Verified working, or explicitly Blocked by hardware, external dependency or approval with a concrete dependency and work bucket; no requirement is removed from this list to imply completion or to fit hardware limits.
