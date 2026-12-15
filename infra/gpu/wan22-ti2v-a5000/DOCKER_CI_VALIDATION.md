# Build & validate the worker image without renting a GPU or downloading weights

Local laptop status: **Docker CLI not installed** → use the CI route below (or install Docker Desktop later at $0 GPU rental).

## What we can validate without spend

| Check | How | Needs GPU? | Needs weights? |
| --- | --- | --- | --- |
| Bearer auth, durable jobs, asset transfer | `pytest tests/test_worker.py` | No | No |
| Package / Dockerfile pins present | `tsx --test tests/gpu-infra.test.ts` | No | No |
| Wan source pin + `generate.py` / `WanTI2V` present | `Dockerfile.ci` curl of GitHub archive | No | No |
| Full CUDA + torch + flash-attn image | Main `Dockerfile` on a free/self-hosted builder | Build needs CUDA **toolkit image**, not a rented inference Pod | No |
| Actual T2V/I2V MP4 | Approved GPU host + weights | Yes | Yes — **out of scope until approval** |

## Route A — local pytest (already works here)

```bash
python -m pytest infra/gpu/wan22-ti2v-a5000/tests/test_worker.py -q
npx tsx --test tests/gpu-infra.test.ts
```

## Route B — `Dockerfile.ci` (no NVIDIA runtime)

Uses `python:3.11-slim`, installs API deps, fetches **Wan code only**, runs pytest.

```bash
cd infra/gpu/wan22-ti2v-a5000
docker build -f Dockerfile.ci -t uas-wan22-ti2v:ci .
docker run --rm \
  -e WORKER_ALLOW_INSECURE_TEST=true \
  -e WORKER_AUTH_TOKEN=test-token-with-24-chars-min \
  uas-wan22-ti2v:ci
```

This is the preferred **no-spend** image validation when Docker is available but no GPU is attached.

## Route C — GitHub Actions (no paid GPU)

Workflow: `.github/workflows/wan22-worker-ci.yml`

- Runs on `ubuntu-latest` (GitHub-hosted; no RunPod)
- Builds `Dockerfile.ci`
- Runs containerized pytest
- Does **not** pull HF weights, does **not** call RunPod, does **not** need secrets for GPU

Enable by pushing to GitHub (or `act` locally). Free-tier Actions minutes apply to the GitHub account — still **no GPU rental**.

## Route D — full CUDA image (still no weights / no Pod)

Only when a machine has Docker + ability to pull `nvidia/cuda:*` (build-time download of base layers is not a RunPod Pod):

```bash
docker build -t uas-wan22-ti2v:local .
# Optional: docker run without --gpus to confirm /health refuses inference
```

flash-attn compile may require significant CPU RAM/time; still **not** model-weight download and **not** RunPod spend.

## Explicitly out of scope until approval

- `huggingface-cli download Wan-AI/Wan2.2-TI2V-5B`
- Creating a RunPod / Vast Pod
- Adding account credits
- Claiming inference works without inspected AI MP4s
