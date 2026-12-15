"""Verified transfer of genuine AI MP4 outputs into the private asset library."""

from __future__ import annotations

import hashlib
import json
import os
import shutil
from dataclasses import asdict, dataclass
from pathlib import Path


@dataclass
class AssetTransferResult:
    ok: bool
    assetPath: str | None
    sha256: str | None
    bytes: int
    metadataPath: str | None
    message: str


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_mp4(path: Path) -> tuple[bool, str]:
    if not path.exists():
        return False, "Output path does not exist."
    size = path.stat().st_size
    if size < 32:
        return False, "Output file is too small to be a valid MP4."
    header = path.read_bytes()[:12]
    # ISO BMFF: size(4) + 'ftyp'
    if b"ftyp" not in header:
        return False, "Output is not an ISO BMFF/MP4 (missing ftyp)."
    return True, "ok"


def transfer_to_asset_library(
    source_mp4: Path,
    *,
    job_id: str,
    owner_id: str,
    library_dir: Path | None = None,
    kind: str = "genuine-ai-wan22-ti2v",
) -> AssetTransferResult:
    library_dir = Path(library_dir or os.environ.get("ASSET_LIBRARY_DIR", "/var/lib/wan-worker/asset-library"))
    ok, reason = verify_mp4(source_mp4)
    if not ok:
        return AssetTransferResult(
            ok=False,
            assetPath=None,
            sha256=None,
            bytes=0,
            metadataPath=None,
            message=reason,
        )

    owner_safe = owner_id.replace("/", "_").replace("..", "_")
    dest_dir = library_dir / owner_safe / job_id
    dest_dir.mkdir(parents=True, exist_ok=True)
    dest = dest_dir / "output.mp4"
    shutil.copy2(source_mp4, dest)
    digest = _sha256(dest)
    # Re-verify after copy
    ok2, reason2 = verify_mp4(dest)
    if not ok2:
        dest.unlink(missing_ok=True)
        return AssetTransferResult(
            ok=False,
            assetPath=None,
            sha256=None,
            bytes=0,
            metadataPath=None,
            message=f"Post-copy verification failed: {reason2}",
        )
    if digest != _sha256(source_mp4):
        dest.unlink(missing_ok=True)
        return AssetTransferResult(
            ok=False,
            assetPath=None,
            sha256=None,
            bytes=0,
            metadataPath=None,
            message="Checksum mismatch after asset-library copy.",
        )

    meta = {
        "jobId": job_id,
        "ownerId": owner_id,
        "kind": kind,
        "sha256": digest,
        "bytes": dest.stat().st_size,
        "sourcePath": str(source_mp4),
        "assetPath": str(dest),
        "note": "Genuine Wan 2.2 AI inference output — not FFmpeg conventional rendering.",
    }
    meta_path = dest_dir / "metadata.json"
    meta_path.write_text(json.dumps(meta, indent=2, sort_keys=True), encoding="utf-8")
    return AssetTransferResult(
        ok=True,
        assetPath=str(dest),
        sha256=digest,
        bytes=dest.stat().st_size,
        metadataPath=str(meta_path),
        message="Transferred and verified into private asset library.",
    )


def transfer_result_dict(result: AssetTransferResult) -> dict:
    return asdict(result)
