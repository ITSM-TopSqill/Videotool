# A5000 host-RAM risk — documented answer (no rental)

**Verdict: Secure Cloud RTX A5000 with 25 GB system RAM is NOT considered viable for the official Wan 2.2 TI2V-5B offload path.** Item 2 remains **BLOCKED** for that SKU.

## Official path memory layout (from Wan source)

Checkpoint sizes (HF tree, listed artifacts):

| Artifact | ≈ GiB |
| --- | --- |
| UMT5-XXL encoder `models_t5_umt5-xxl-enc-bf16.pth` | **10.58** |
| DiT shards (3× safetensors) | **≈ 18.63** |
| Wan2.2 VAE | **≈ 2.63** |
| **Weights on disk** | **≈ 31.8** |

From `wan/textimage2video.py` (`WanTI2V`):

1. T5 is constructed on **CPU** and with `--t5_cpu` stays on CPU for encoding → **~10.6 GiB** resident.
2. DiT (`WanModel.from_pretrained`) uses `init_on_cpu=True` by default → DiT loads on **CPU** first → **~18.6 GiB**.
3. With `--offload_model True`, DiT is moved **to GPU** for the sampling loop (peak VRAM measured elsewhere ≈ **24.0 GiB** on 4090), then moved **back to CPU** after sampling.
4. At process init (and again after offload-back), **T5 + DiT can both be CPU-resident** ≈ **29.2 GiB** of parameters alone, before OS, Python, allocator fragmentation, activations, or VAE staging.

## Practical minimum host RAM

| Floor | Value | Rationale |
| --- | --- | --- |
| Hard lower bound (weights only) | **≥ 32 GiB** | T5+DiT simultaneous CPU residency |
| Practical minimum (recommended) | **≥ 48 GiB** | + OS, CUDA context, PyTorch caching, ffmpeg, worker |
| Comfortable | **64 GiB** | Headroom for spikes / failed reclaim after `.cpu()` |

Community reports: 4090 peak VRAM ≈ 24,008 MiB at 121 frames / 720p; needs `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True` for VAE decode. That confirms VRAM is already at the 24 GB ceiling; it does **not** reduce host RAM need for `--t5_cpu` + CPU init/offload.

## RunPod Secure A5000 (current public listing)

| Spec | Value |
| --- | --- |
| VRAM | 24 GB (matches official VRAM floor on paper) |
| System RAM | **25 GB** |
| vCPU | 9 |
| Price | **$0.27 / hr** |

**25 GB < 29.2 GiB T5+DiT** → expected outcome: host OOM / heavy swap thrash during load or offload-back. **Do not assume viability.**

## Higher-RAM same-class alternative (do NOT rent without new approval)

Not an A40. Same 24 GB VRAM class with more system RAM on RunPod Secure Cloud (pricing page 2026-11-25):

| SKU | VRAM | System RAM | Secure $/hr | Delta vs A5000 |
| --- | --- | --- | --- | --- |
| RTX A5000 (current target) | 24 GB | **25 GB** | $0.27 | — |
| **RTX 4090** | 24 GB | **41 GB** | **$0.89** | **+$0.62 / hr** |

- 41 GB is above the 32 GiB hard bound but **still below the 48 GiB practical recommendation** → **marginal / unproven**; may work if allocator releases DiT pages while on GPU, but not guaranteed.
- Prefer a host with **≥ 48–64 GB system RAM + ≥ 24 GB VRAM** when selecting a Pod in console (verify the listed RAM before deploy).
- A40 48 GB VRAM remains **separate approval** and is **not** requested here.

## Disk / startup (unchanged planning)

- Weights ≈ 31.8 GiB download; plan **80–100 GB** network volume.
- Cold start dominated by image build / flash-attn / weight mount — tens of minutes.
- Per-clip: docs claim ~5 s 720p under ~9 minutes on consumer GPU with offload.

## Policy for the worker

`MIN_RECOMMENDED_HOST_RAM_GB=48` (default). If detected host RAM is below this, `/v1/generate` returns **503** and does not start `generate.py`.

## Successor SKU (no rental yet)

See **`GPU_SKU_COMPARISON.md`**. Recommended first host: **RunPod Secure L40 (48 GB VRAM / 94 GB RAM @ $0.82/hr)**. A40/A6000 (50 GB RAM) are marginal; 4090 (41 GB) fails the practical floor; Vast.ai GB200 is out of pilot budget.
