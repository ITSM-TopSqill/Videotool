# Video Studio — Feature Specification & Acceptance Checklist

Status snapshot: 25 November 2026.  
Status key: **Not started** · **In development** · **Implemented but unverified** · **Verified working** · **Blocked by external provider/approval**.

Genuine AI never equals FFmpeg. Conventional assembly remains the honest working path until approved remote owned inference produces real generative MP4s.

Primary GPU proposal (not authorized): **RunPod Secure Cloud L40** (48 GB VRAM / 94 GB RAM). A5000 is **blocked** on host RAM. No rental, weight download, or paid API without explicit approval.

---

## Phase A — Interface & design system

| Requirement | Status | Evidence |
| --- | --- | --- |
| Premium creative shell (not generic admin) | Implemented but unverified | `app/video-studio.css`, `components/dashboard/video-studio.tsx` vs-* shell |
| Left tool navigation | Implemented but unverified | Create modes, Brief, Script, Storyboard, Media, Voice, Export, Jobs |
| Central preview canvas | Implemented but unverified | Preview player; empty state until real export |
| Timeline strip | Implemented but unverified | Multi-track + zoom + playhead + ruler |
| Right inspector (media, scenes, projects, versions) | Implemented but unverified | Inspector rail |
| Top toolbar (new/save/undo/redo/generate/export) | Implemented but unverified | Topbar actions |
| Eight+ creation modes accessible in one project system | Verified working (inventory) | Mode cards + `VIDEO_CREATION_MODES`; A–G matrix in `mode-completion.ts` |
| Responsive desktop/tablet | Implemented but unverified | CSS breakpoints ≤1100px stack layout |
| Honest AI / provider status strip | Implemented but unverified | Status pills; Wan worker marked blocked |

Browser visual QA of the new shell: **Not started** (needs signed-in walkthrough against running app).

---

## Phase B — Project, scene, timeline, storyboard

| Requirement | Status | Notes |
| --- | --- | --- |
| Scene add/remove/duplicate/reorder | Verified working | Editing helpers + UI; drag reorder in inspector |
| Split / merge scenes | Verified working | `editing.ts` + storyboard controls |
| Undo / redo | Verified working | Local editor stacks |
| Multi-track timeline read model | Verified working | video / voiceover / music / caption / overlay |
| Timeline zoom + playhead + ruler | Implemented but unverified | UI wired; not E2E browser-tested |
| Clip trim (source start/end) | Verified working | Scene fields → FFmpeg export |
| Transitions (cut / fade) | Verified working | Conventional export path |
| Autosave | Not started | Manual save + versions today |
| Version history / restore | Verified working | API + inspector |
| Folders / team ACL UI | Not started | Workspace/tenant isolation exists at API |

---

## Phase C — Rendering, assets, export, jobs

| Requirement | Status | Notes |
| --- | --- | --- |
| FFmpeg MP4 export (H.264) | Verified working | Worker + acceptance MP4s for conventional modes |
| Aspect ratios 16:9, 9:16, 1:1, 4:5 | Verified working | Plus 3:2 |
| HD / Full HD | Verified working | Capability gated |
| 4K | Blocked / gated | Requires verified opt-in flags |
| Audio mix (VO, music, source) | Verified working | Conventional |
| Subtitles / caption cues | Verified working | Burn/export path tested in suites |
| Branding / logo | Verified working | Conventional overlay |
| Job queue, retry, cancel | Verified working | Render + generation jobs |
| Usage / credit ledger units | Implemented but unverified | Not a payment system |
| 30-minute / long-form generative export | Not verified | Duration validated as target only |

---

## Phases D–H — AI adapters (honest status)

| Capability | Status |
| --- | --- |
| Wan 2.2 TI2V-5B package + owned worker (no weights) | Implemented but unverified (code/CI only) |
| Text-to-Video generative MP4 | **Verified (pilot)** — Wan TI2V-5B on Secure A40; `wan-a40-t2v.mp4` |
| Image-to-Video generative motion | **Verified (pilot)** — Wan TI2V-5B I2V; `wan-a40-i2v.mp4` |
| Video-to-Video generative restyle | **Blocked by approval** |
| Neural enhancement (AI upscale/denoise/RIFE) | **Blocked by approval** — FFmpeg scale/hqdn3d is conventional only |
| Automatic AI highlight discovery | **Blocked / not claimed** — manual ranges only |
| Genuine TTS / dubbing | **Blocked by dependency/approval** |
| AI presenter / lip-sync / avatar | **Blocked by dependency/approval** |

---

## Phase I — Nine creation modes (A–G summary)

Live matrix: `getVideoModeCompletionMatrix()` / `/video-ai/status` → `modeCompletion`.

| Mode | A UI | B API | C Conventional | D AI integrate | E AI inference | F Quality | G Edit/export |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Text-to-Video | Verified | Verified | Verified | Unverified | **Blocked** | Partial | Verified |
| Image-to-Video | Verified | Verified | Verified | Unverified | **Blocked** | Partial | Verified |
| Video-to-Video | Verified | Verified | Verified (reframe) | Unverified | **Blocked** | Partial | Verified |
| Clip-to-Video | Verified | Verified | Verified | N/A / limited | — | Partial | Verified |
| Enhancement / repurpose | Verified | Verified | Verified (FFmpeg) | Unverified | **Blocked** | Partial | Verified |
| Long → Shorts | Verified (manual) | Verified | Verified | Auto AI **not claimed** | **Blocked** | Partial | Verified |
| Presentation-to-Video | Verified | Verified | Verified (slide stills) | TTS/avatar **Blocked** | **Blocked** | Partial | Verified |
| Image Sequence-to-Video | Verified | Verified | Verified | Motion AI **Blocked** | **Blocked** | Partial | Verified |
| Product-image marketing | Verified | Verified | Verified (stills) | Animation **Blocked** | **Blocked** | Partial | Verified |

---

## Phase J — QA, security, acceptance evidence

| Gate | Status |
| --- | --- |
| Unit / integration / tenant isolation tests | Verified working (existing suites) |
| Unified preflight quality report | Implemented but unverified (browser) — `project-quality-check.ts` + Export panel; unit-tested |
| Heuristic pasted-transcript → reels | Implemented but unverified — **not ASR**; labeled honestly |
| Conventional acceptance MP4s | Verified working for listed modes |
| Generative acceptance MP4s (10 areas in mandate §14) | **Not started / Blocked** — no spend |
| Browser E2E of new vs-* shell | Implemented but unverified (partial) — desktop + mobile screenshots; 9 modes in DOM; full save/export click path still open |
| Accessibility pass on new shell | Implemented but unverified — static audit PASS; live AT/keyboard walkthrough partial |
| Nine-mode consistency automation | Verified working — `tests/video-mode-consistency.test.ts` |
| AI capability candidate documentation | Verified working (docs only) — `docs/VIDEO_AI_CAPABILITY_CANDIDATES.md` |
| L40 operations procedures (no rent) | Implemented but unverified — `scripts/L40_OPERATIONS.md` |

---

## Acceptance evidence files (conventional only)

- `.local-media/video-acceptance/text-to-video-latest.mp4`
- `.local-media/video-acceptance/image-to-video-latest.mp4`
- Additional mode evidence referenced from `REQUIREMENT_CHECKLIST.md`

Do **not** mark generative features Verified working from UI, stubs, or FFmpeg alone.
