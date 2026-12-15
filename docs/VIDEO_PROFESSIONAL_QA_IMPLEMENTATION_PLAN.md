# Professional QA Implementation Plan

**Date:** 26 November 2026  
**Rule:** Technical validity ≠ professional quality. Actual outputs must be inspected for QUALITY VERIFIED.

## Layers

| Layer | Automated? | Checks |
| --- | --- | --- |
| L0 Job integrity | Yes | Status, tenant, checksum, duration clamp |
| L1 Technical MP4 | Yes | ffprobe codec/WxH/fps/duration/nb_frames |
| L2 Motion / anti-still | Semi | Frame-diff mean; flag near-static |
| L3 Flicker / temporal | Semi | Frame variance spikes |
| L4 Audio | Semi | Loudness, clipping, A/V offset if claimed sync |
| L5 Lip-sync | Semi + human | Mouth landmark vs audio energy |
| L6 Subtitles | Semi | WER vs transcript sample |
| L7 Category scorecard | Human-primary | Acceptance matrix gates |
| L8 Export integrity | Yes | Re-download hash, playback sample |

## Category emphasis

| Category | Extra automated | Extra human |
| --- | --- | --- |
| Cinematic | Multi-clip duration sum | Continuity, camera grammar |
| Podcasts | Caption timing | Intelligibility |
| Presenters | Sync offset | Identity, consent record |
| Product demos | Resolution readability heuristic | Step clarity, UI text |
| Marketing | First-3s energy | Hook/CTA/brand |
| Documentary | Claim label scan | Attribution honesty |
| Social | Aspect/safe margin | Caption size |
| Custom | Declared gate list | Matches brief |

## Implementation steps

1. Central `runExportTechnicalQa(assetId)` using ffprobe (partial exists).  
2. Store QA findings on job/asset metadata.  
3. Block QUALITY VERIFIED badge without L7 human sign-off.  
4. Golden sets per category (fixtures + approved generations).  
5. CI: L0–L1 only without GPU; L2+ on approved runners.

**Effort:** 8–14 eng-days.  
**Current:** Preflight quality check + export dimension helper; no full L2–L7 pipeline.
