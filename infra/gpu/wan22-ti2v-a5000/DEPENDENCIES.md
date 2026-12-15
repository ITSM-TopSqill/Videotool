# Wan 2.2 TI2V worker — dependency pins & reproducible build

**No model weights are downloaded by these steps.**

## Pinned versions (image build)

| Component | Version / pin |
| --- | --- |
| Base image | `nvidia/cuda:12.1.1-cudnn8-devel-ubuntu22.04` |
| Python | system 3.10 on Ubuntu 22.04 |
| PyTorch | `2.4.1` from `https://download.pytorch.org/whl/cu121` |
| torchvision | `0.19.1` |
| torchaudio | `2.4.1` |
| flash-attn | `2.7.0.post2` (fallback: unpinned build if wheel missing) |
| transformers | `4.49.0` (Wan upper bound historically ≤4.51.3) |
| diffusers | `0.31.0` |
| numpy | `1.26.4` (`<2` per Wan) |
| Wan-Video/Wan2.2 | git SHA `1ea34ff48f87168174e12956e200b1d908b1c5ff` |
| Checkpoint (operator, later) | `Wan-AI/Wan2.2-TI2V-5B` rev `921dbaf3f1674a56f47e83fb80a34bac8a8f203e` |

Worker API pins: see `worker/requirements.txt`.  
ML pins: see `worker/requirements-ml.txt`.  
Build args: `WAN22_GIT_SHA`, `TORCH_VERSION`, `FLASH_ATTN_VERSION`, `CUDA_IMAGE`.

## Official inference command (wired by worker)

```bash
python generate.py --task ti2v-5B --size 1280*704 \
  --ckpt_dir $WEIGHTS_DIR \
  --offload_model True --convert_model_dtype --t5_cpu \
  --prompt "..." --save_file /path/out.mp4
```

I2V adds `--image /path/to.jpg`. Portrait size: `704*1280`.

## Reproducible build steps (on an approved CUDA Docker host)

```bash
cd infra/gpu/wan22-ti2v-a5000
export WORKER_AUTH_TOKEN="$(openssl rand -hex 24)"   # do not commit
docker build -t uas-wan22-ti2v:local .
# Smoke config only — no weights:
docker run --rm -e WORKER_AUTH_TOKEN -e INFERENCE_APPROVED=false uas-wan22-ti2v:local \
  python3 -c "from worker.runtime import assess_runtime; print(assess_runtime())"
```

## Local laptop note (this workspace)

Docker CLI and NVIDIA drivers are **not** available on the current audit machine. The Dockerfile and pins are verified by review + unit tests; **the image has not been built here**. Do not claim a successful GPU inference run until MP4s exist.
