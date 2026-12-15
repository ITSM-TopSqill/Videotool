# Owned Wan worker setup (reproducible)

**No public hosted inference. No Pod create from this doc alone.**

In this codebase **provider** = the approved generation **backend adapter**. Prefer `VIDEO_AI_PROVIDER=owned` pointing at **your** GPU/RunPod/Wan worker. That is not a paid SaaS requirement. Conventional FFmpeg Export MP4 is a separate path.

## Exact environment variables (app server)

```bash
VIDEO_AI_PROVIDER=owned
OWNED_INFERENCE_WORKER_URL=https://<worker-host>:8080
OWNED_INFERENCE_WORKER_TOKEN=<openssl rand -hex 24>
VIDEO_AI_PROVIDER_APPROVED=false   # flip to true only after health passes
GPU_SPENDING_APPROVED=false        # required before creating paid GPU resources
```

Verify wiring (no fake media):

```bash
npm run video:ai-verify
```

Worker host (Docker package under `infra/gpu/wan22-ti2v-a5000`):

```bash
WORKER_AUTH_TOKEN=<same as OWNED_INFERENCE_WORKER_TOKEN>
INFERENCE_APPROVED=true            # only after weights + CUDA ready on host
```

## Validation steps

1. Build/run worker image per `infra/gpu/wan22-ti2v-a5000/README.md` (weights not in git).
2. Confirm health endpoint responds with bearer auth.
3. Set app env URL + token (server-only).
4. Call `GET /api/.../video-ai/status` and confirm `ownedWorkerReadiness.readyForProductionJobs` is false until `VIDEO_AI_PROVIDER_APPROVED=true`.
5. With approval false/missing URL: create generation job → status `WAITING_FOR_PROVIDER` (no network to public APIs).
6. **Paid bootstrap:** quote A40 Secure (~$0.59/hr) or chosen SKU, verify live stock + prepaid balance, obtain **explicit confirmation**, then create Pod.

## Refusal behavior

- Missing URL → client `null` / readiness not configured
- Short token → hard error, no request
- Approval false → submit/get/cancel/download throw; jobs wait
- Never Fal / Runway / RunPod public generation endpoints
