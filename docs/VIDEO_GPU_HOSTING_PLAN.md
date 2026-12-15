# Owned Wan worker — GPU hosting plan (no auto-provision)

**Status:** Prepared for review. **No GPU rental, credit purchase, or paid storage is authorized by this document.**  
**Active phase:** Video-only. **A40 pilot is the preserved reference.** L40 is **not** a required milestone.

Portable target: RunPod Secure Cloud now → GCP later. Provider APIs are infrastructure adapters only.

## 1. Reference and optional future SKUs

| Item | Recommendation | Notes |
| --- | --- | --- |
| **Reference (completed)** | **NVIDIA A40** Secure | Pilot Pod `n9sw7hb8prrds8`; evidence preserved; spend ≈$0.34 |
| Optional future | NVIDIA L40 Secure | Not mandatory; only if separately authorized later |
| Blocked | Secure **A5000** | ~25 GB host RAM insufficient for official Wan offload |
| VRAM | ≥40 GB practical for TI2V-5B short clips with offload | Measure before promising longer/higher res |
| System RAM | ≥64 GB preferred; 48 GB minimum for official offload path | Documented in `HOST_RAM_ANALYSIS.md` |
| CUDA / PyTorch | Match image `runpod/pytorch:…cu128…torch280` or pinned Dockerfile | Keep worker image CUDA-compatible with Wan 2.2 |

## 2. Software stack

- Docker image: `infra/gpu/wan22-ti2v-a5000/Dockerfile` (+ `Dockerfile.ci` for CI validation without weights).
- Code: official `Wan-Video/Wan2.2` + worker FastAPI (`worker/app.py`).
- Attention: prefer flash-attn when install fits budget; SDPA fallback works but was used on the A40 pilot.
- Weights: `Wan-AI/Wan2.2-TI2V-5B` — download **only** after `MODEL_WEIGHT_DOWNLOAD_APPROVED`.
- Auth: `WORKER_AUTH_TOKEN` (≥24 chars); never expose to browsers.
- Env gates: `INFERENCE_APPROVED`, `VIDEO_AI_PROVIDER_APPROVED` / `GPU_SPENDING_APPROVED` on the app side.

## 3. Storage and networking

- Ephemeral Pod disk for code/runtime.
- Optional network volume for weights/outputs — **create only after explicit spend auth**.
- Private HTTPS to worker URL; bearer + `X-Owner-Id`.
- App pulls MP4 via `GET /v1/jobs/{id}/output`; stages I2V stills via `POST /v1/assets/upload`.

## 4. Cost model (estimates only)

| Cost | Estimate |
| --- | --- |
| L40 Secure hourly | Quote live from catalog before any rental (historically ~$0.82/hr class) |
| A40 Secure hourly | Pilot was **$0.59/hr** |
| Pilot actual spend | **≈$0.34** for A40 T2V+I2V + terminate (evidence preserved) |
| Per generation | Dominated by cold start + sample steps + `frame_num`; expect minutes on cold host |
| Storage / transfer | Network volume + egress — quote before enable |
| Hard rule | No create without explicit authorization and a hard cap |

## 5. Operations

1. Preflight stock + balance + projected cost.
2. Create Pod only after written spend approval.
3. Bootstrap weights (if approved) → health `/health` → runtime `/v1/runtime`.
4. Point app `OWNED_INFERENCE_WORKER_URL` + token.
5. Run one short T2V acceptance (`frame_num≥121` when quality-testing).
6. Terminate Pod and delete paid volumes immediately after the approved window.
7. Monitor: job leases, cancel flags, disk growth, balance delta.

## 6. Failure recovery

- Durable job store on worker disk; stale lease recovery on startup.
- App generation worker: 90s leases, retry, cancel forwarding, usage refund on failure.
- Never leave idle paid GPUs running.

## 7. Future GCP

Keep worker HTTP contract (`/v1/generate`, upload, output, cancel) stable so RunPod ↔ GCP is a host swap, not a product rewrite.
