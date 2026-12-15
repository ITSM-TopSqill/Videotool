"""Durable on-disk job store with ownership, leases, cancel flags, and recovery."""

from __future__ import annotations

import json
import os
import time
import uuid
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Literal

JobState = Literal["QUEUED", "RUNNING", "SUCCEEDED", "FAILED", "CANCELLED"]

DEFAULT_LEASE_SECONDS = 900


@dataclass
class JobRecord:
    jobId: str
    ownerId: str
    state: JobState
    progress: float
    mode: str
    prompt: str
    idempotencyKey: str
    createdAt: float
    updatedAt: float
    message: str = ""
    negativePrompt: str | None = None
    durationSeconds: int = 4
    aspectRatio: str = "16:9"
    resolution: str = "HD"
    sourceImageUrl: str | None = None
    outputPath: str | None = None
    outputUrl: str | None = None
    assetLibraryPath: str | None = None
    pid: int | None = None
    leaseOwner: str | None = None
    leaseExpiresAt: float | None = None
    cancelRequested: bool = False
    attempt: int = 0
    maxAttempts: int = 1
    errorCode: str | None = None
    kind: str = "genuine-ai-wan22-ti2v"  # never "ffmpeg-conventional"


class JobStore:
    def __init__(self, root: Path | None = None) -> None:
        self.root = Path(root or os.environ.get("JOBS_DIR", "/var/lib/wan-worker/jobs"))
        self.root.mkdir(parents=True, exist_ok=True)
        self._index = self.root / "idempotency-index.json"
        if not self._index.exists():
            self._write_json(self._index, {})

    def _job_path(self, job_id: str) -> Path:
        safe = job_id.replace("/", "_").replace("..", "_")
        return self.root / f"{safe}.json"

    def _write_json(self, path: Path, data: Any) -> None:
        tmp = path.with_suffix(path.suffix + ".tmp")
        tmp.write_text(json.dumps(data, indent=2, sort_keys=True), encoding="utf-8")
        tmp.replace(path)

    def _read_json(self, path: Path) -> dict[str, Any]:
        return json.loads(path.read_text(encoding="utf-8"))

    def save(self, job: JobRecord) -> JobRecord:
        job.updatedAt = time.time()
        self._write_json(self._job_path(job.jobId), asdict(job))
        return job

    def get(self, job_id: str) -> JobRecord | None:
        path = self._job_path(job_id)
        if not path.exists():
            return None
        data = self._read_json(path)
        return JobRecord(**{k: data[k] for k in JobRecord.__dataclass_fields__ if k in data})

    def require_owned(self, job_id: str, owner_id: str) -> JobRecord:
        job = self.get(job_id)
        if not job:
            raise KeyError("Unknown job.")
        if job.ownerId != owner_id:
            raise PermissionError("Job does not belong to this owner.")
        return job

    def find_by_idempotency(self, owner_id: str, key: str) -> JobRecord | None:
        index = self._read_json(self._index)
        entry = index.get(f"{owner_id}:{key}")
        if not entry:
            return None
        return self.get(entry)

    def register_idempotency(self, owner_id: str, key: str, job_id: str) -> None:
        index = self._read_json(self._index)
        index[f"{owner_id}:{key}"] = job_id
        self._write_json(self._index, index)

    def create(
        self,
        *,
        owner_id: str,
        mode: str,
        prompt: str,
        idempotency_key: str,
        negative_prompt: str | None = None,
        duration_seconds: int = 4,
        aspect_ratio: str = "16:9",
        resolution: str = "HD",
        source_image_url: str | None = None,
        max_attempts: int = 1,
    ) -> JobRecord:
        existing = self.find_by_idempotency(owner_id, idempotency_key)
        if existing:
            return existing
        now = time.time()
        job = JobRecord(
            jobId=f"wan22-{uuid.uuid4()}",
            ownerId=owner_id,
            state="QUEUED",
            progress=0,
            mode=mode,
            prompt=prompt,
            negativePrompt=negative_prompt,
            durationSeconds=duration_seconds,
            aspectRatio=aspect_ratio,
            resolution=resolution,
            sourceImageUrl=source_image_url,
            idempotencyKey=idempotency_key,
            createdAt=now,
            updatedAt=now,
            message="Queued for owned Wan 2.2 TI2V inference.",
            maxAttempts=max_attempts,
        )
        self.save(job)
        self.register_idempotency(owner_id, idempotency_key, job.jobId)
        return job

    def acquire_lease(self, job_id: str, worker_id: str, lease_seconds: int = DEFAULT_LEASE_SECONDS) -> JobRecord:
        job = self.get(job_id)
        if not job:
            raise KeyError("Unknown job.")
        now = time.time()
        if (
            job.leaseOwner
            and job.leaseOwner != worker_id
            and job.leaseExpiresAt
            and job.leaseExpiresAt > now
            and job.state == "RUNNING"
        ):
            raise RuntimeError("Job lease held by another worker.")
        job.leaseOwner = worker_id
        job.leaseExpiresAt = now + lease_seconds
        job.state = "RUNNING"
        job.attempt += 1
        job.message = "Lease acquired; inference starting."
        return self.save(job)

    def renew_lease(self, job_id: str, worker_id: str, lease_seconds: int = DEFAULT_LEASE_SECONDS) -> JobRecord:
        job = self.get(job_id)
        if not job:
            raise KeyError("Unknown job.")
        if job.leaseOwner != worker_id:
            raise RuntimeError("Cannot renew lease for a different owner.")
        job.leaseExpiresAt = time.time() + lease_seconds
        return self.save(job)

    def request_cancel(self, job_id: str, owner_id: str) -> JobRecord:
        job = self.require_owned(job_id, owner_id)
        job.cancelRequested = True
        if job.state in ("QUEUED", "RUNNING"):
            job.state = "CANCELLED"
            job.message = "Cancelled by owner."
            job.progress = max(job.progress, 0)
        return self.save(job)

    def recover_stale_leases(self, now: float | None = None) -> list[JobRecord]:
        """Mark expired RUNNING leases as FAILED so a restart can requeue or stop."""
        now = now if now is not None else time.time()
        recovered: list[JobRecord] = []
        for path in self.root.glob("wan22-*.json"):
            job = self.get(path.stem)
            if not job:
                continue
            if job.state != "RUNNING":
                continue
            if job.leaseExpiresAt and job.leaseExpiresAt < now:
                if job.attempt < job.maxAttempts and not job.cancelRequested:
                    job.state = "QUEUED"
                    job.message = "Recovered after expired lease; re-queued."
                    job.leaseOwner = None
                    job.leaseExpiresAt = None
                    job.pid = None
                else:
                    job.state = "FAILED"
                    job.errorCode = "LEASE_EXPIRED"
                    job.message = "Lease expired; job failed after restart/recovery."
                    job.leaseOwner = None
                    job.pid = None
                recovered.append(self.save(job))
        return recovered

    def list_jobs(self) -> list[JobRecord]:
        jobs: list[JobRecord] = []
        for path in sorted(self.root.glob("wan22-*.json")):
            job = self.get(path.stem)
            if job:
                jobs.append(job)
        return jobs
