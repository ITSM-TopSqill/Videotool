# Wan 2.2 TI2V-5B owned worker (RunPod / GCP portable)

**Status:** Local runtime + security fixes applied. **No GPU rental, no weight download, no spend.**  
**Inference has not been executed** — do not claim working generation until inspected AI MP4s exist.  
**Recommended first GPU (on paper):** RunPod Secure **L40** — see `GPU_SKU_COMPARISON.md`. **Spending not requested.**

See also `READINESS_AUDIT.md`, `HOST_RAM_ANALYSIS.md`, `DEPENDENCIES.md`, `DOCKER_CI_VALIDATION.md`.

## Goal

Run **our own** Wan 2.2 TI2V-5B weights on a GPU we control for genuine:

- Text-to-Video
- Image-to-Video

Forbidden substitutes: hosted Wan APIs, RunPod public gen endpoints, FFmpeg labeled as AI.

## Hardware

| SKU | Verdict |
| --- | --- |
| A5000 24/25 @ $0.27 | **BLOCKED** (host RAM) |
| **L40 48/94 @ $0.82** | **Recommended** first pilot |
| A40 48/50 @ $0.59 | Marginal RAM; secondary |
| 4090 24/41 @ $0.89 | Not for first pilot |
| Vast GB200 ~$8–9/hr | Reject for $8 pilot |

## Package

| Path | Purpose |
| --- | --- |
| `Dockerfile` | CUDA 12.1 devel + torch 2.4.1 + flash-attn + pinned Wan2.2 code (no weights) |
| `worker/` | Auth, durable jobs, generate.py runner, asset-library transfer |
| `DEPENDENCIES.md` | Pins + reproducible build |
| `HOST_RAM_ANALYSIS.md` | A5000 RAM verdict |
| `tests/test_worker.py` | Auth / jobs / runtime / outputs tests (no GPU) |

## Authorization gates

- `WORKER_AUTH_TOKEN` / `OWNED_INFERENCE_WORKER_TOKEN` — required (≥24 chars); server-side only
- `INFERENCE_APPROVED=true` — operator gate after weights + runtime ready
- `GPU_SPENDING_APPROVED` / `MODEL_WEIGHT_DOWNLOAD_APPROVED` — spend gates (unset = refuse)
- Generation requires: Wan code + weights + CUDA + approval + host RAM ≥ `MIN_RECOMMENDED_HOST_RAM_GB` (default 48)

There is **no** `WAN_GENERATE_ENABLED` shortcut.

## App server env (Universal AI Studio)

Never expose the token to browsers. Set only on the Next.js server:

| Variable | Required | Purpose |
| --- | --- | --- |
| `VIDEO_AI_PROVIDER` | yes | Must be `owned` |
| `OWNED_INFERENCE_WORKER_URL` | yes | Worker base URL (e.g. `https://host:8080`) |
| `OWNED_INFERENCE_WORKER_TOKEN` | yes | Same secret as worker auth (≥24 chars) |
| `VIDEO_AI_PROVIDER_APPROVED` | yes | `true` only after health + spend confirmation |
| `GPU_SPENDING_APPROVED` | for Pod create | Required before any paid GPU bootstrap |

Validation:

1. `assessOwnedWorkerReadiness()` / `GET …/video-ai/status` → `ownedWorkerReadiness`
2. Production generation jobs stay `WAITING_FOR_PROVIDER` when URL/token/approval missing (no public endpoints)
3. Before paid bootstrap: quote hourly cost, check Secure stock + prepaid balance, **stop for explicit confirmation**

See `features/video-studio/owned-worker-readiness.ts`.

## Local verification (this machine)

```bash
# API/security tests (no Docker/GPU required)
python -m pytest infra/gpu/wan22-ti2v-a5000/tests/test_worker.py -q
npx tsx --test tests/gpu-infra.test.ts
```

Docker CLI is not available on the current laptop — image build deferred to an approved CUDA host.
