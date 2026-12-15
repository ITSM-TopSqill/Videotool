"""Invoke official Wan 2.2 generate.py as a cancellable subprocess.

This is genuine AI inference — not FFmpeg conventional rendering.
"""

from __future__ import annotations

import os
import signal
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

from .jobs import JobRecord, JobStore
from .runtime import assess_runtime, which_python


@dataclass
class GenerateResult:
    ok: bool
    output_path: Path | None
    message: str
    returncode: int | None = None
    log_tail: str = ""


def map_size(aspect_ratio: str, resolution: str) -> str:
    """Official TI2V sizes are 1280*704 or 704*1280 only."""
    ar = (aspect_ratio or "16:9").strip()
    if ar in ("9:16", "3:4", "2:3", "portrait"):
        return "704*1280"
    return "1280*704"


def frame_num_for_duration(duration_seconds: int) -> int:
    """Wan expects 4n+1 frames at 24 fps. Cap for first experiments."""
    frames = int(duration_seconds) * 24 + 1
    # nearest 4n+1
    n = max(0, (frames - 1) // 4)
    return n * 4 + 1


def build_generate_command(
    job: JobRecord,
    *,
    wan_home: Path,
    weights_dir: Path,
    output_path: Path,
    image_path: Path | None = None,
) -> list[str]:
    size = map_size(job.aspectRatio, job.resolution)
    cmd = [
        which_python(),
        str(wan_home / "generate.py"),
        "--task",
        "ti2v-5B",
        "--size",
        size,
        "--ckpt_dir",
        str(weights_dir),
        "--offload_model",
        "True",
        "--convert_model_dtype",
        "--t5_cpu",
        "--frame_num",
        str(frame_num_for_duration(job.durationSeconds)),
        "--prompt",
        job.prompt,
        "--save_file",
        str(output_path),
    ]
    if job.mode == "IMAGE_TO_VIDEO":
        if not image_path:
            raise ValueError("IMAGE_TO_VIDEO requires a local image path.")
        cmd.extend(["--image", str(image_path)])
    return cmd


CancelCheck = Callable[[], bool]


def run_generate(
    job: JobRecord,
    store: JobStore,
    *,
    outputs_dir: Path,
    image_path: Path | None = None,
    cancel_check: CancelCheck | None = None,
    runner: Callable[..., subprocess.CompletedProcess[str]] | None = None,
) -> GenerateResult:
    status = assess_runtime()
    if not status.canAttemptInference:
        return GenerateResult(
            ok=False,
            output_path=None,
            message=status.message,
            returncode=None,
        )

    outputs_dir.mkdir(parents=True, exist_ok=True)
    output_path = outputs_dir / f"{job.jobId}.mp4"
    wan_home = Path(status.wanHome)
    weights_dir = Path(status.weightsDir)
    cmd = build_generate_command(
        job,
        wan_home=wan_home,
        weights_dir=weights_dir,
        output_path=output_path,
        image_path=image_path,
    )

    job.message = "Starting official Wan generate.py (genuine AI, not FFmpeg)."
    job.progress = 5
    store.save(job)

    # Allow dependency injection for unit tests without CUDA/weights.
    if runner is not None:
        completed = runner(cmd, job=job, output_path=output_path)
        if completed.returncode != 0:
            return GenerateResult(
                ok=False,
                output_path=None,
                message=f"generate.py failed with code {completed.returncode}",
                returncode=completed.returncode,
                log_tail=(completed.stderr or completed.stdout or "")[-2000:],
            )
        if not output_path.exists():
            return GenerateResult(
                ok=False,
                output_path=None,
                message="generate.py exited 0 but MP4 output is missing.",
                returncode=0,
            )
        return GenerateResult(ok=True, output_path=output_path, message="Succeeded.", returncode=0)

    env = os.environ.copy()
    env["PYTHONUNBUFFERED"] = "1"
    # Prefer expandable segments on 24 GB cards (community/official VAE decode tip).
    env.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

    proc = subprocess.Popen(
        cmd,
        cwd=str(wan_home),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        start_new_session=True,
    )
    job.pid = proc.pid
    store.save(job)

    log_chunks: list[str] = []
    assert proc.stdout is not None
    while True:
        if cancel_check and cancel_check():
            _kill_process_group(proc.pid)
            proc.wait(timeout=30)
            return GenerateResult(
                ok=False,
                output_path=None,
                message="Cancelled during generate.py.",
                returncode=proc.returncode,
                log_tail="".join(log_chunks)[-2000:],
            )
        line = proc.stdout.readline()
        if line:
            log_chunks.append(line)
            if len(log_chunks) > 500:
                log_chunks = log_chunks[-250:]
            job.progress = min(95.0, job.progress + 0.2)
            job.message = "Wan generate.py running."
            store.renew_lease(job.jobId, job.leaseOwner or "worker")
        elif proc.poll() is not None:
            break
        else:
            time.sleep(0.2)

    rc = proc.wait()
    job.pid = None
    store.save(job)
    tail = "".join(log_chunks)[-2000:]
    if rc != 0:
        return GenerateResult(
            ok=False,
            output_path=None,
            message=f"generate.py failed with code {rc}",
            returncode=rc,
            log_tail=tail,
        )
    if not output_path.exists() or output_path.stat().st_size < 32:
        return GenerateResult(
            ok=False,
            output_path=None,
            message="generate.py finished but durable MP4 output is missing or empty.",
            returncode=rc,
            log_tail=tail,
        )
    return GenerateResult(ok=True, output_path=output_path, message="Succeeded.", returncode=rc, log_tail=tail)


def _kill_process_group(pid: int) -> None:
    try:
        os.killpg(pid, signal.SIGTERM)
    except (ProcessLookupError, PermissionError, AttributeError):
        try:
            os.kill(pid, signal.SIGTERM)
        except (ProcessLookupError, PermissionError, OSError):
            pass
    time.sleep(1)
    try:
        os.killpg(pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError, AttributeError):
        try:
            os.kill(pid, signal.SIGKILL)
        except (ProcessLookupError, PermissionError, OSError):
            pass
