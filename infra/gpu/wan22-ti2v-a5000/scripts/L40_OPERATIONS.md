# L40 pilot operations

**SKU:** RunPod Secure Cloud **L40** only (`runpod-l40-48g`).  
**Model:** `Wan-AI/Wan2.2-TI2V-5B` @ `921dbaf3f1674a56f47e83fb80a34bac8a8f203e`.  
**Hard cap:** **$8 cumulative** (GPU + storage + downloads + all associated charges).  
**A5000:** hard-refused in `infra/gpu/adapters/runpod.ts`.

Chat authorization for this single pilot already exists. Do **not** re-ask for spend approval.  
Do **not** create Pods, buy credits, or rent GPUs until `RUNPOD_API_KEY` is configured and preflight PASSes.

## 0. Credentials (secure)

1. Set `RUNPOD_API_KEY` in the **process environment** or uncommitted **`.env.local`** (gitignored via `.env*`).
2. Optional: `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` only if weight download requires auth.
3. Never print, log, commit, or ship secrets to browser bundles. Loader: `infra/gpu/secure-env.ts`.

## 1. Preflight (required; no paid resources)

```bash
npm run gpu:l40-preflight
```

Checks (abort on any failure; **zero** Pods created):

| Check | Requirement |
| --- | --- |
| Credentials | `RUNPOD_API_KEY` present (length only logged) |
| API authentication | RunPod GraphQL `myself` succeeds |
| Account credit | `clientBalance` ≥ projected total under $8 |
| L40 Secure availability | `gpuTypes` for NVIDIA L40; stock ≠ None |
| Projected total cost | Planned path ≤ **$8** hard cap |

Preserved evidence (do not overwrite):

- `.local-media/video-acceptance/l40-pilot-ABORT.json`
- `.local-media/video-acceptance/l40-pilot-cost-forecast.json`

Resume state: `.local-media/video-acceptance/l40-pilot-resume-state.json`

## 2. Resume path (same model / scope / budget)

```bash
npm run gpu:l40-resume
```

Default: re-runs preflight only. Does **not** create paid infrastructure.  
Even with `L40_PILOT_EXECUTE=true`, automatic Pod creation stays disabled in-repo — continue only via this runbook after an explicit operator action.

## 3. Model download (only after preflight PASS + explicit continue)

1. Attach ≥80 GB network volume to the Pod (counts against the $8 cap).
2. Download **exactly** `Wan-AI/Wan2.2-TI2V-5B` at the pinned revision.
3. Record checksum / revision in the acceptance evidence folder.
4. Never download weights onto the customer laptop as a substitute.

## 4. Startup (only after preflight PASS + explicit continue)

1. Prefer a prebuilt CUDA PyTorch image; avoid multi-hour flash-attn rebuilds that burn the cap.
2. Set `WORKER_AUTH_TOKEN`; keep `INFERENCE_APPROVED` unset until `/health` is green.
3. Submit **one T2V** and **one I2V** via the **owned** worker API — never RunPod public generation endpoints.
4. Stop the Pod immediately after evidence; delete network volume the same day.
5. Reconcile spend ≤ $8.

## 5. AI product gate

AI **T2V** and **I2V** remain **blocked** in the product matrix until genuine Wan inference produces validated MP4s (not FFmpeg text-card / Ken Burns substitutes).

## 6. No-spend validation today

- `npm run gpu:l40-preflight` / `gpu:l40-resume` (read-only)
- `tests/l40-pilot-preflight.test.ts` + `tests/gpu-infra.test.ts`
- `Dockerfile.ci` + GHA workflow (no GPU rental, no weight download)
