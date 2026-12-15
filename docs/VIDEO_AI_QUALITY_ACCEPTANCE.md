# Video AI quality acceptance (Wan / owned worker)

**Status:** Specification only. The A40 pilot proved **genuine inference**, not **professional quality**.

## 1. Why A40 pilot outputs differed

| Clip | What you see | Root cause |
| --- | --- | --- |
| `wan-a40-i2v.mp4` (circle / teal frame) | Abstract graphic, little subject identity | **I2V source was a PIL placeholder** (`wan-a40-i2v-source.png`: navy + yellow circle + blue bar). Wan correctly conditioned on that still. Prompt asked for “leaves / daylight” — **prompt≠image**. |
| `wan-a40-t2v.mp4` (rainy street) | Photoreal scene, mild motion | Real **text-only** TI2V generation. Looks better because there was no abstract conditioning image. |
| Both ~2.04 s | Feels like a still if you blink | CLI used `--frame_num 49` (4n+1) ≈ **2 s @ 24 fps**. Wan config default `frame_num` is **121** (~5 s). Short clip + **slow push-in** prompt + SDPA path → motion is real but subtle. |

Other pilot constraints (not excuses for calling quality “done”):

- Attention: **PyTorch SDPA fallback** (flash-attn skipped for budget).
- Steps: **30** (config default sample_steps often 50).
- Host: **A40 50 GB RAM** (marginal vs L40 94 GB).
- Not product-integrated: ran `generate.py` on a rented Pod, not Video Studio jobs.

## 2. Professional quality gates (must all pass)

Do **not** mark professional quality verified from “MP4 exists.”

| ID | Gate | Pass criteria |
| --- | --- | --- |
| Q-SUB | Subject | Clearly identifiable subject(s) matching the prompt / reference |
| Q-MOT | Motion | Meaningful movement across ≥80% of duration (not near-static) |
| Q-CAM | Camera | Natural camera motion when requested; no random warps |
| Q-TMP | Temporal | No flicker, morphing, identity collapse, or scene jump |
| Q-LIT | Look | Coherent lighting, composition, detail for the stated style |
| Q-STILL | Anti-still | Mean frame-diff and human scrub confirm video ≠ single still |
| Q-DUR | Duration | Meets requested duration (±10%) within model max (target **5–10 s** when supported; Wan TI2V-5B first bar: **≥5 s / frame_num≥121** for acceptance clips) |
| Q-TECH | Technical | H.264 (or agreed codec), correct WxH, fps, ffprobe + sha256 recorded |
| Q-I2V | I2V input | Photographic / product still — **never** geometric placeholders for acceptance |
| Q-META | Provenance | Checkpoint id + revision, seed, steps, guidance, size, attention backend logged |

## 3. Integration gates (separate from visual quality)

| ID | Gate | App status (no live GPU host) |
| --- | --- | --- |
| I-AUTH | Server→worker bearer auth; secrets never in browser | **Wired** — `OWNED_INFERENCE_WORKER_TOKEN` server-only; worker `/v1/*` requires bearer |
| I-TENANT | Owner / org / workspace isolation on submit/get/cancel | **Wired** — `X-Owner-Id` + `ownerId=organization_id`; crash recovery passes owner from job |
| I-JOB | Real job submit, progress, cancel, retry, leases, idempotency | **Wired in code** — generation worker + durable worker job store; **live E2E open** |
| I-ASSET | Secure transfer into shared asset library | **Wired** — worker `/v1/assets/upload` + `/v1/jobs/{id}/output` → `persistAiGenerationExport` |
| I-USAGE | Credit reserve / settle / release | **Wired** — `reserveVideoUsage` / `settleVideoUsageForJob` on create/success/fail/cancel |
| I-HIST | Job + generation version history | **Wired** — `video_generation_jobs` + asset version groups |

**Not verified:** end-to-end in-app generation against a running Wan worker with weights. Do not claim product integration complete until that E2E passes.

## 4. Four acceptance levels (never collapse these)

1. **Successful model execution** — generate.py / adapter completed.
2. **Technically valid MP4** — codec, dims, fps, duration, sha256 probe OK.
3. **Visually acceptable** — identifiable subject + meaningful motion; no static masquerade.
4. **Professional quality verified** — category scorecard + human review pass.

## 5. Category-specific quality evaluations

Each production category needs its own scorecard (reuse Q-* plus category axes):

| Category | Extra gates |
| --- | --- |
| Cinematic / movie | Continuity across scenes, camera grammar, lighting coherence |
| Animation / cartoons | Style consistency, character identity, line/color stability |
| Podcasts / conversations | Speech intelligibility, speaker separation, multi-cam rhythm |
| Interviews / presenters | Lip-sync, eye-line, presenter identity, gesture naturalness |
| Product / project demos | Product identity preservation, readable UI/screen detail, step clarity |
| Marketing / ads | Brand colors/logo safe area, CTA readability, hook in first second |
| Documentary / educational | Factual framing honesty, readable graphics, pacing for comprehension |
| Social / creator | Platform crop safe areas, caption legibility, vertical composition |
| Custom | Planner-defined gates matching the brief |

Audio axes (when speech/music present): loudness, clipping, sync, subtitle correctness.

## 6. Detailed category scorecards (evaluation templates)

Do **not** mark any category “professional quality verified” without representative outputs reviewed against these gates.

### Shared gates (all categories)
Q-SUB, Q-MOT, Q-CAM, Q-TMP, Q-LIT, Q-STILL, Q-DUR, Q-TECH, Q-META from §2.

### Cinematic / movie
- Continuity of wardrobe/location across scenes  
- Camera grammar matches brief (push-in ≠ random warp)  
- Emotional beat readable without audio  

### Animation / cartoons
- Style lock across scenes  
- Character identity stable (no morph)  
- Do not score Wan photoreal pilots as animation passes  

### Podcasts / conversations
- Speech intelligibility  
- Speaker change clarity  
- Caption sync when present  

### Interviews / presenters
- Presenter identity  
- Lip-sync (only if avatar path used)  
- Eye-line / framing professional  

### Product / project demos
- Product/UI readable  
- Step order correct  
- No false “AI demo” if conventional assembly  

### Marketing / advertising
- Hook in first ~1–3s  
- CTA readable  
- Brand color/logo safe  

### Documentary / educational
- Claim honesty / source notes when factual  
- Pacing suitable for comprehension  
- Graphics legible  

### Social / creator
- Vertical safe areas  
- Caption legibility on mobile  
- Loop-friendly ending optional  

### Custom
- Gates derived from approved planner brief  

## 7. Next quality experiment (requires fresh explicit spend auth)

A40 reference evidence already exists. Any new rental (A40, L40, or other) needs **new** authorization — L40 is not required.

When authorized:

- Prefer `frame_num=121`, photographic I2V, motion-rich T2V prompts  
- Score with category scorecards above  
- No automatic rental from this document
