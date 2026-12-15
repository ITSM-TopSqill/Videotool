# Cloud GPU Inference Architecture

Browser customers never need local GPUs, Python, or model installs.  
Genuine AI video inference runs on **our remote workers** using **our weights**.

Governed by [PERMANENT_PRODUCT_DIRECTIVE.md](../PERMANENT_PRODUCT_DIRECTIVE.md).

## Customer path

1. Use Video Studio in the browser.  
2. Configure prompts / images / settings.  
3. Submit async generation jobs.  
4. See real job status/progress.  
5. Preview, edit, save, download.  
6. Manage projects, assets, versions.

Inference location: **owned GPU worker** (after approval).  
Conventional FFmpeg remains an honest fallback and is never labeled as AI.

## What we own

- Orchestration / workflow engine  
- Model & capability registry  
- Inference job management  
- GPU worker communication (`OWNED_INFERENCE_WORKER_URL`)  
- Model deployment adapters + Docker packages  
- Usage / credit accounting hooks  
- Output storage & delivery  
- Quality evaluation  
- Tenant isolation  
- Future fine-tuning / optimization infrastructure  

Open weights bootstrap ownership; proprietary models are the long-term goal.

## GPU infrastructure decision

| Role | Provider | Notes |
| --- | --- | --- |
| **Development (initial)** | **RunPod Secure Cloud Pods** | Recommended SKU: **L40** (48 GB VRAM / 94 GB RAM, ~$0.82/hr reference) |
| Blocked (dev) | RunPod **RTX A5000** 24/25 | **Host RAM insufficient** for official Wan TI2V offload |
| Fallback (dev) | RunPod **A40** 48/50 | Only if L40 unavailable; thin RAM margin; **separate approval** |
| **Production (planned)** | **Google Cloud Platform** | After Video Studio completion; same worker image |

Proposed first-experiment budget: **$25 USD maximum** — **proposal only, not spend permission**.

Provider-specific APIs stay behind `infra/gpu` adapters. The app must not depend on RunPod-only APIs.

## First self-hosted experiment

- Model: **Wan 2.2 TI2V-5B**  
- Modes: Text-to-Video + Image-to-Video  
- Package: `infra/gpu/wan22-ti2v-a5000/`  
- Must use our weights + our worker  
- **Forbidden:** hosted Wan APIs, RunPod public generation endpoints, fal/Runway as substitutes for this experiment  

Before rental: verify **L40** Secure listing (VRAM + system RAM), offload options, Docker config, acceptance tests, cost estimate (`scripts/estimate-costs.mjs`). Do not rent A5000 for this workload.

## Authorization

No rental, weight download, paid API, or cloud provisioning without explicit authorization.  
No auto-retry of paid jobs, no idle pods left running, no automatic instance recreation.

## Code map

| Path | Role |
| --- | --- |
| `infra/gpu/types.ts` | Portable contracts |
| `infra/gpu/adapters/runpod.ts` | RunPod adapter (refuses spend by default) |
| `infra/gpu/adapters/gcp.ts` | Future GCP stub |
| `infra/gpu/owned-inference-worker.ts` | HTTP client to our worker |
| `infra/gpu/wan22-ti2v-a5000/` | Wan TI2V deployment package (name historical; targets L40; A5000 blocked) |
| `/video-ai/status` | Exposes GPU plan + worker status + A–G matrix |
