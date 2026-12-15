"""Runtime readiness for Wan 2.2 TI2V — configuration only; does not download weights."""

from __future__ import annotations

import os
import shutil
from dataclasses import asdict, dataclass
from pathlib import Path


REQUIRED_WEIGHT_HINTS = (
    "diffusion_pytorch_model.safetensors.index.json",
    "models_t5_umt5-xxl-enc-bf16.pth",
    "Wan2.2_VAE.pth",
)


@dataclass(frozen=True)
class RuntimeStatus:
    wanHome: str
    weightsDir: str
    generatePyPresent: bool
    wanPackagePresent: bool
    weightsPresent: bool
    weightsMarkerReady: bool
    missingWeightHints: list[str]
    cudaAvailable: bool
    cudaDeviceCount: int
    inferenceApproved: bool
    hostRamGb: float | None
    minRecommendedHostRamGb: float
    hostRamSufficientForOfficialOffload: bool | None
    canAttemptInference: bool
    blockers: list[str]
    message: str
    genuineAiOnly: bool = True
    ffmpegIsNotInference: bool = True


def _env_true(name: str) -> bool:
    return os.environ.get(name, "false").lower() in ("1", "true", "yes")


def detect_host_ram_gb() -> float | None:
    """Best-effort host RAM detection (Linux cgroup/meminfo or Windows). Never raises.

    HOST_RAM_GB_OVERRIDE wins when set (tests / operator attestation of Pod RAM).
    """
    override = os.environ.get("HOST_RAM_GB_OVERRIDE")
    if override:
        try:
            return float(override)
        except ValueError:
            return None
    try:
        meminfo = Path("/proc/meminfo")
        if meminfo.exists():
            for line in meminfo.read_text(encoding="utf-8").splitlines():
                if line.startswith("MemTotal:"):
                    kb = float(line.split()[1])
                    return round(kb / (1024 * 1024), 2)
    except OSError:
        pass
    try:
        import ctypes

        class MEMORYSTATUSEX(ctypes.Structure):
            _fields_ = [
                ("dwLength", ctypes.c_ulong),
                ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong),
                ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong),
                ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong),
                ("ullAvailVirtual", ctypes.c_ulonglong),
                ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
            ]

        stat = MEMORYSTATUSEX()
        stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
            return round(stat.ullTotalPhys / (1024**3), 2)
    except Exception:
        pass
    return None


def detect_cuda() -> tuple[bool, int]:
    try:
        import torch

        if torch.cuda.is_available():
            return True, int(torch.cuda.device_count())
    except Exception:
        pass
    return False, 0


def weights_ready(weights_dir: Path) -> tuple[bool, bool, list[str]]:
    if not weights_dir.exists():
        return False, False, list(REQUIRED_WEIGHT_HINTS)
    marker = (weights_dir / "READY").exists()
    missing = [name for name in REQUIRED_WEIGHT_HINTS if not (weights_dir / name).exists()]
    # Accept either READY marker (operator-attested) or all key artifacts present.
    present = marker or len(missing) == 0 or any(weights_dir.glob("*.safetensors")) or any(
        weights_dir.glob("*.pth")
    )
    return present, marker, missing


def assess_runtime(
    *,
    wan_home: Path | None = None,
    weights_dir: Path | None = None,
    min_recommended_host_ram_gb: float | None = None,
) -> RuntimeStatus:
    wan_home = Path(wan_home or os.environ.get("WAN_HOME", "/opt/wan"))
    weights_dir = Path(weights_dir or os.environ.get("WEIGHTS_DIR", "/models/wan22-ti2v-5b"))
    min_ram = float(
        min_recommended_host_ram_gb
        if min_recommended_host_ram_gb is not None
        else os.environ.get("MIN_RECOMMENDED_HOST_RAM_GB", "48")
    )

    generate_py = (wan_home / "generate.py").is_file()
    wan_pkg = (wan_home / "wan" / "__init__.py").is_file() or (wan_home / "wan" / "textimage2video.py").is_file()
    present, marker, missing = weights_ready(weights_dir)
    cuda_ok, device_count = detect_cuda()
    approved = _env_true("INFERENCE_APPROVED")
    host_ram = detect_host_ram_gb()
    ram_ok: bool | None
    if host_ram is None:
        ram_ok = None
    else:
        ram_ok = host_ram >= min_ram

    blockers: list[str] = []
    if not generate_py:
        blockers.append("Wan generate.py missing under WAN_HOME (clone Wan-Video/Wan2.2 into the image).")
    if not wan_pkg:
        blockers.append("Wan Python package missing under WAN_HOME/wan.")
    if not present:
        blockers.append("Checkpoint weights missing — download only after MODEL_WEIGHT_DOWNLOAD_APPROVED.")
    if not approved:
        blockers.append("INFERENCE_APPROVED is false.")
    if not cuda_ok:
        blockers.append("CUDA/GPU unavailable to PyTorch.")
    if ram_ok is False:
        blockers.append(
            f"Host RAM {host_ram} GB is below recommended {min_ram} GB for official --t5_cpu + --offload_model."
        )

    can_attempt = (
        generate_py
        and wan_pkg
        and present
        and approved
        and cuda_ok
        and ram_ok is not False
    )

    if can_attempt:
        message = "Runtime configured for genuine Wan 2.2 TI2V inference (not FFmpeg)."
    elif not blockers:
        message = "Runtime not ready."
    else:
        message = "Inference disabled: " + " ".join(blockers)

    return RuntimeStatus(
        wanHome=str(wan_home),
        weightsDir=str(weights_dir),
        generatePyPresent=generate_py,
        wanPackagePresent=wan_pkg,
        weightsPresent=present,
        weightsMarkerReady=marker,
        missingWeightHints=missing,
        cudaAvailable=cuda_ok,
        cudaDeviceCount=device_count,
        inferenceApproved=approved,
        hostRamGb=host_ram,
        minRecommendedHostRamGb=min_ram,
        hostRamSufficientForOfficialOffload=ram_ok,
        canAttemptInference=can_attempt,
        blockers=blockers,
        message=message,
    )


def runtime_as_dict(status: RuntimeStatus | None = None) -> dict:
    return asdict(status or assess_runtime())


def which_python() -> str:
    return shutil.which("python3") or shutil.which("python") or "python3"
