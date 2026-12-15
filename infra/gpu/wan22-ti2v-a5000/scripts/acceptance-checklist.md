# Deployment / acceptance checklist — Wan 2.2 owned worker

**Updated:** 2026-11-25 (GPU re-selection; no spend)  
**Recommended first GPU:** RunPod Secure **L40** (48 GB VRAM / 94 GB RAM @ **$0.82/hr**) — see `GPU_SKU_COMPARISON.md`.  
**A5000:** still **BLOCKED** (25 GB RAM).  
**Spending approval:** **not requested**.

| # | Item | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Checkpoint / license | **PASS** | `Wan-AI/Wan2.2-TI2V-5B`, Apache-2.0 |
| 2 | Host RAM / VRAM for first pilot | **PASS for L40** / **BLOCKED for A5000 & 4090** | L40 94 GB RAM; A40/A6000 50 GB marginal; 4090 41 GB fail practical |
| 3 | Docker / CUDA / PyTorch / Wan deps | **PASS** (pins) | Main `Dockerfile` + `Dockerfile.ci`; image build deferred to CI/Docker host |
| 4 | Download size / storage | **PASS** | ≈31.8 GiB weights; 80 GB network volume plan |
| 5 | Cost surface + $8 pilot on L40 | **PASS** (math) | ~$7.2 for 8 h + 3 d volume; contingency fits $8 |
| 6 | Worker security / durable jobs | **PASS** | Auth, JobStore, asset library; tests green |
| 7 | generate.py integration | **PASS** (wired, not executed) | No AI MP4 yet |
| 8 | Minimal T2V+I2V acceptance | **PASS** (defined) | Not executed |
| 9 | Nothing activated | **PASS** | No Pod / weights / credits |
| 10 | SKU comparison complete | **PASS** | `GPU_SKU_COMPARISON.md` |
| 11 | No-spend Docker validation route | **PASS** (defined) | `DOCKER_CI_VALIDATION.md` + `Dockerfile.ci` + GHA workflow |

## SKU shortlist (Secure Cloud)

| Rank | SKU | $/hr | RAM | First-pilot? |
| --- | --- | --- | --- | --- |
| 1 | **L40** | 0.82 | 94 | **Yes — recommended** |
| 2 | A40 | 0.59 | 50 | Only if L40 unavailable + thin RAM accepted |
| 3 | A6000 | 0.69 | 50 | No (worse than A40) |
| — | 4090 | 0.89 | 41 | No |
| — | Vast GB200 | ~8–9 | ~239 | No |
| — | A5000 | 0.27 | 25 | No |

## Before any future approval (do not run yet)

1. Re-verify L40 Secure price + **listed system RAM** in Runpod console.
2. Build/validate via `Dockerfile.ci` or GHA (no weights).
3. Explicit written approval for **L40 rental + weight download** (separate from this document).
4. Network volume 80 GB; set `WORKER_AUTH_TOKEN`; mount weights; `INFERENCE_APPROVED` only after `/health` ready.
5. One genuine T2V + one genuine I2V MP4 → evidence → destroy Pod.

## Proposed pilot (proposal only)

| | USD |
| --- | --- |
| Hard cap | **8.00** |
| L40 clean-path floor | ~3.30–4.00 |
| Ceiling proposal | 25.00 |
