"""
Owned Wan 2.2 TI2V inference worker.

Genuine AI inference via official generate.py — not FFmpeg, not hosted Wan APIs.
Requires bearer auth. Jobs and outputs are durable on disk.
Generation runs only when the real runtime is configured (weights + Wan code + CUDA + approval).
"""

from __future__ import annotations

import base64
import os
import threading
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, Header, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from .asset_library import transfer_to_asset_library
from .auth import AuthDep
from .generate_runner import run_generate
from .jobs import JobStore
from .runtime import assess_runtime, runtime_as_dict

WEIGHTS_DIR = Path(os.environ.get("WEIGHTS_DIR", "/models/wan22-ti2v-5b"))
OUTPUTS_DIR = Path(os.environ.get("OUTPUTS_DIR", "/var/lib/wan-worker/outputs"))
JOBS_DIR = Path(os.environ.get("JOBS_DIR", "/var/lib/wan-worker/jobs"))
ASSET_LIBRARY_DIR = Path(os.environ.get("ASSET_LIBRARY_DIR", "/var/lib/wan-worker/asset-library"))
WORKER_ID = os.environ.get("WORKER_ID", "wan-worker-1")
MAX_DURATION = int(os.environ.get("MAX_DURATION_SECONDS", "5"))

app = FastAPI(title="Universal AI Studio Owned Wan Worker", version="0.2.0")
store = JobStore(JOBS_DIR)
_lock = threading.Lock()


class GenerateRequest(BaseModel):
    mode: Literal["TEXT_TO_VIDEO", "IMAGE_TO_VIDEO"]
    prompt: str = Field(min_length=1, max_length=4000)
    negativePrompt: str | None = None
    durationSeconds: int = Field(default=4, ge=1, le=30)
    aspectRatio: str = "16:9"
    resolution: str = "HD"
    sourceImageUrl: str | None = None
    idempotencyKey: str = Field(min_length=8, max_length=128)
    ownerId: str | None = Field(default=None, max_length=128)


class UploadAssetRequest(BaseModel):
    """Authenticated server→worker image staging for I2V (no browser credentials)."""

    filename: str = Field(min_length=1, max_length=200)
    contentBase64: str = Field(min_length=8, max_length=25_000_000)
    ownerId: str | None = Field(default=None, max_length=128)


def _owner_from_headers(x_owner_id: str | None, body_owner: str | None) -> str:
    owner = (x_owner_id or body_owner or "").strip()
    if not owner:
        raise HTTPException(400, "ownerId is required (X-Owner-Id header or body.ownerId).")
    return owner


@app.on_event("startup")
def on_startup() -> None:
    _bootstrap_worker()


def _bootstrap_worker() -> None:
    # Fail closed if auth secret missing (except explicit test harness).
    if os.environ.get("WORKER_ALLOW_INSECURE_TEST", "").lower() not in ("1", "true"):
        from .auth import get_required_token

        get_required_token()
    OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
    ASSET_LIBRARY_DIR.mkdir(parents=True, exist_ok=True)
    recovered = store.recover_stale_leases()
    if recovered:
        # Durable recovery after restart — no secrets logged.
        print(f"Recovered {len(recovered)} stale job lease(s).")


@app.get("/health")
def health() -> dict[str, Any]:
    """Unauthenticated liveness. Does not expose tokens or job payloads."""
    status = assess_runtime(weights_dir=WEIGHTS_DIR)
    return {
        "ok": True,
        "service": "owned-wan22-ti2v-worker",
        "version": "0.2.0",
        "runtime": runtime_as_dict(status),
        "jobsDir": str(JOBS_DIR),
        "outputsDir": str(OUTPUTS_DIR),
        "maxDurationSeconds": MAX_DURATION,
        "authRequiredForMutations": True,
        "distinction": {
            "genuineAiInference": True,
            "ffmpegConventionalRendering": False,
            "note": "This worker only runs Wan generate.py. FFmpeg paths live in the app Video Studio, not here.",
        },
    }


@app.get("/v1/runtime")
def runtime_status(_: AuthDep) -> dict[str, Any]:
    return runtime_as_dict(assess_runtime(weights_dir=WEIGHTS_DIR))


@app.post("/v1/assets/upload")
def upload_asset(
    body: UploadAssetRequest,
    _: AuthDep,
    x_owner_id: str | None = Header(default=None, alias="X-Owner-Id"),
) -> dict[str, str]:
    """Stage an owner-scoped still for I2V. Returns a worker-local path (not a public URL)."""
    owner = _owner_from_headers(x_owner_id, body.ownerId)
    name = Path(body.filename).name
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else "png"
    if ext not in {"png", "jpg", "jpeg", "webp"}:
        raise HTTPException(400, "Only png/jpg/webp stills are accepted for I2V staging.")
    try:
        raw = base64.b64decode(body.contentBase64, validate=True)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(400, "contentBase64 is invalid.") from exc
    if len(raw) < 32 or len(raw) > 18_000_000:
        raise HTTPException(400, "Staged image must be between 32 bytes and 18 MB.")
    dest_dir = ASSET_LIBRARY_DIR / "uploads" / owner.replace("/", "_")
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / f"{uuid.uuid4().hex}.{ext if ext != 'jpeg' else 'jpg'}"
    dest.write_bytes(raw)
    return {"path": str(dest), "sourceImageUrl": str(dest)}


@app.post("/v1/generate")
def generate(
    body: GenerateRequest,
    _: AuthDep,
    x_owner_id: str | None = Header(default=None, alias="X-Owner-Id"),
) -> dict[str, str]:
    if body.durationSeconds > MAX_DURATION:
        raise HTTPException(400, f"durationSeconds capped at {MAX_DURATION} for first experiment.")
    if body.mode == "IMAGE_TO_VIDEO" and not body.sourceImageUrl:
        raise HTTPException(400, "IMAGE_TO_VIDEO requires sourceImageUrl.")

    owner = _owner_from_headers(x_owner_id, body.ownerId)
    status = assess_runtime(weights_dir=WEIGHTS_DIR)
    if not status.inferenceApproved:
        raise HTTPException(403, "INFERENCE_APPROVED is false. No model was loaded and no GPU inference ran.")
    if not status.weightsPresent:
        raise HTTPException(
            503,
            "Wan 2.2 TI2V-5B weights are not present in WEIGHTS_DIR. Download only after MODEL_WEIGHT_DOWNLOAD_APPROVED.",
        )
    if not status.generatePyPresent or not status.wanPackagePresent:
        raise HTTPException(
            503,
            "Wan 2.2 runtime code is not installed under WAN_HOME. Image must clone Wan-Video/Wan2.2.",
        )
    if not status.cudaAvailable:
        raise HTTPException(503, "CUDA/GPU unavailable. Genuine Wan inference cannot run.")
    if status.hostRamSufficientForOfficialOffload is False:
        raise HTTPException(
            503,
            (
                f"Host RAM {status.hostRamGb} GB is below recommended "
                f"{status.minRecommendedHostRamGb} GB for official offload. "
                "See HOST_RAM_ANALYSIS.md — Secure A5000 25 GB is not considered viable."
            ),
        )

    job = store.create(
        owner_id=owner,
        mode=body.mode,
        prompt=body.prompt,
        negative_prompt=body.negativePrompt,
        duration_seconds=body.durationSeconds,
        aspect_ratio=body.aspectRatio,
        resolution=body.resolution,
        source_image_url=body.sourceImageUrl,
        idempotency_key=body.idempotencyKey,
    )

    # Synchronous first-experiment path under lock (one GPU job at a time).
    with _lock:
        fresh = store.get(job.jobId)
        if fresh and fresh.state == "SUCCEEDED" and fresh.outputUrl:
            return {"jobId": job.jobId}
        _execute_job(job.jobId, owner)

    return {"jobId": job.jobId}


def _execute_job(job_id: str, owner_id: str) -> None:
    job = store.require_owned(job_id, owner_id)
    if job.cancelRequested:
        job.state = "CANCELLED"
        job.message = "Cancelled before start."
        store.save(job)
        return

    store.acquire_lease(job_id, WORKER_ID)
    job = store.require_owned(job_id, owner_id)

    image_path: Path | None = None
    if job.mode == "IMAGE_TO_VIDEO" and job.sourceImageUrl:
        # Only local paths under controlled dirs for first experiment (no SSRF fetch).
        candidate = Path(job.sourceImageUrl)
        if not candidate.is_file():
            job.state = "FAILED"
            job.errorCode = "SOURCE_IMAGE_MISSING"
            job.message = "sourceImageUrl must be a local file path on the worker for this experiment."
            store.save(job)
            return
        image_path = candidate

    def cancel_check() -> bool:
        current = store.get(job_id)
        return bool(current and current.cancelRequested)

    result = run_generate(
        job,
        store,
        outputs_dir=OUTPUTS_DIR,
        image_path=image_path,
        cancel_check=cancel_check,
    )
    job = store.require_owned(job_id, owner_id)
    if job.cancelRequested or (result.message.startswith("Cancelled")):
        job.state = "CANCELLED"
        job.message = result.message
        job.pid = None
        store.save(job)
        return

    if not result.ok or not result.output_path:
        job.state = "FAILED"
        job.errorCode = "GENERATE_FAILED"
        job.message = result.message
        if result.log_tail:
            job.message = f"{result.message} | log: {result.log_tail[-400:]}"
        job.pid = None
        store.save(job)
        return

    transfer = transfer_to_asset_library(
        result.output_path,
        job_id=job.jobId,
        owner_id=owner_id,
        library_dir=ASSET_LIBRARY_DIR,
    )
    if not transfer.ok:
        job.state = "FAILED"
        job.errorCode = "ASSET_TRANSFER_FAILED"
        job.message = transfer.message
        job.outputPath = str(result.output_path)
        store.save(job)
        return

    job.state = "SUCCEEDED"
    job.progress = 100
    job.outputPath = str(result.output_path)
    job.assetLibraryPath = transfer.assetPath
    job.outputUrl = f"file://{transfer.assetPath}"
    job.message = "Genuine Wan 2.2 AI MP4 ready in private asset library."
    job.pid = None
    store.save(job)


@app.get("/v1/jobs/{job_id}")
def get_job(
    job_id: str,
    _: AuthDep,
    x_owner_id: str | None = Header(default=None, alias="X-Owner-Id"),
) -> dict[str, Any]:
    owner = _owner_from_headers(x_owner_id, None)
    try:
        job = store.require_owned(job_id, owner)
    except KeyError:
        raise HTTPException(404, "Unknown job.") from None
    except PermissionError:
        raise HTTPException(403, "Job does not belong to this owner.") from None
    return {
        "jobId": job.jobId,
        "state": job.state,
        "progress": job.progress,
        "message": job.message,
        "outputUrl": job.outputUrl,
        "assetLibraryPath": job.assetLibraryPath,
        "kind": job.kind,
        "errorCode": job.errorCode,
    }


@app.post("/v1/jobs/{job_id}/cancel")
def cancel_job(
    job_id: str,
    _: AuthDep,
    x_owner_id: str | None = Header(default=None, alias="X-Owner-Id"),
) -> dict[str, str]:
    owner = _owner_from_headers(x_owner_id, None)
    try:
        job = store.request_cancel(job_id, owner)
    except KeyError:
        raise HTTPException(404, "Unknown job.") from None
    except PermissionError:
        raise HTTPException(403, "Job does not belong to this owner.") from None

    if job.pid:
        from .generate_runner import _kill_process_group

        _kill_process_group(job.pid)
        job.pid = None
        store.save(job)
    return {"jobId": job_id, "state": job.state}


@app.get("/v1/jobs/{job_id}/output")
def download_output(
    job_id: str,
    _: AuthDep,
    x_owner_id: str | None = Header(default=None, alias="X-Owner-Id"),
) -> FileResponse:
    """Authenticated MP4 download — browser never receives WORKER_AUTH_TOKEN."""
    owner = _owner_from_headers(x_owner_id, None)
    try:
        job = store.require_owned(job_id, owner)
    except KeyError:
        raise HTTPException(404, "Unknown job.") from None
    except PermissionError:
        raise HTTPException(403, "Job does not belong to this owner.") from None
    if job.state != "SUCCEEDED":
        raise HTTPException(409, f"Job state is {job.state}; output not ready.")
    candidate = job.assetLibraryPath or job.outputPath
    if not candidate:
        raise HTTPException(404, "Job has no output path.")
    path = Path(candidate)
    if not path.is_file():
        raise HTTPException(404, "Output file missing on worker.")
    return FileResponse(path, media_type="video/mp4", filename=f"{job_id}.mp4")
