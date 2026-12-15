# Owned Wan 2.2 TI2V worker — portable across RunPod and GCP.
# Clones Wan inference CODE only. Does NOT download model weights.
#
# Build (on a CUDA-capable Docker host after approval to use that host):
#   docker build -t uas-wan22-ti2v:local .
#
# Reproducible pins: see DEPENDENCIES.md and ARG WAN22_GIT_SHA below.

ARG CUDA_IMAGE=nvidia/cuda:12.1.1-cudnn8-devel-ubuntu22.04
FROM ${CUDA_IMAGE}

ARG WAN22_GIT_SHA=1ea34ff48f87168174e12956e200b1d908b1c5ff
ARG TORCH_INDEX_URL=https://download.pytorch.org/whl/cu121
ARG TORCH_VERSION=2.4.1
ARG FLASH_ATTN_VERSION=2.7.0.post2

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    WAN_HOME=/opt/wan \
    WEIGHTS_DIR=/models/wan22-ti2v-5b \
    JOBS_DIR=/var/lib/wan-worker/jobs \
    OUTPUTS_DIR=/var/lib/wan-worker/outputs \
    ASSET_LIBRARY_DIR=/var/lib/wan-worker/asset-library \
    WORKER_PORT=8080 \
    MAX_DURATION_SECONDS=5 \
    MIN_RECOMMENDED_HOST_RAM_GB=48 \
    PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip python3-venv python3-dev \
    ffmpeg curl ca-certificates \
    build-essential ninja-build \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# API layer first (fast fail / smaller cache layer)
COPY worker/requirements.txt /app/worker/requirements.txt
RUN python3 -m pip install --no-cache-dir -r /app/worker/requirements.txt

# PyTorch CUDA 12.1 wheels (pinned) — torchvision/torchaudio from same index
RUN python3 -m pip install --no-cache-dir \
    --index-url ${TORCH_INDEX_URL} \
    torch==${TORCH_VERSION} torchvision==0.19.1 torchaudio==2.4.1

COPY worker/requirements-ml.txt /app/worker/requirements-ml.txt
RUN python3 -m pip install --no-cache-dir -r /app/worker/requirements-ml.txt

# flash-attn last (needs matching torch + CUDA devel). Optional wheel pin; build from source if needed.
RUN python3 -m pip install --no-cache-dir packaging && \
    python3 -m pip install --no-cache-dir flash-attn==${FLASH_ATTN_VERSION} --no-build-isolation \
    || python3 -m pip install --no-cache-dir flash-attn --no-build-isolation

# Official Wan 2.2 inference code at pinned commit (NO weights)
RUN mkdir -p /tmp/wan-src \
    && curl -fsSL "https://github.com/Wan-Video/Wan2.2/archive/${WAN22_GIT_SHA}.tar.gz" \
      -o /tmp/wan-src/wan22.tar.gz \
    && tar -xzf /tmp/wan-src/wan22.tar.gz -C /tmp/wan-src \
    && mv /tmp/wan-src/Wan2.2-${WAN22_GIT_SHA} ${WAN_HOME} \
    && rm -rf /tmp/wan-src \
    && test -f ${WAN_HOME}/generate.py \
    && test -f ${WAN_HOME}/wan/textimage2video.py \
    && python3 -m pip install --no-cache-dir -e ${WAN_HOME} --no-deps

COPY worker /app/worker
COPY configs /app/configs

RUN mkdir -p ${WEIGHTS_DIR} ${JOBS_DIR} ${OUTPUTS_DIR} ${ASSET_LIBRARY_DIR} \
    && printf '%s\n' \
      "WAN22_GIT_SHA=${WAN22_GIT_SHA}" \
      "TORCH_VERSION=${TORCH_VERSION}" \
      "FLASH_ATTN_VERSION=${FLASH_ATTN_VERSION}" \
      "CUDA_IMAGE=${CUDA_IMAGE}" \
      > /app/RUNTIME_BUILD_INFO.txt

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/health')" || exit 1

# WORKER_AUTH_TOKEN must be provided at runtime. Weights mount is operator-managed.
CMD ["python3", "-m", "uvicorn", "worker.app:app", "--host", "0.0.0.0", "--port", "8080"]
