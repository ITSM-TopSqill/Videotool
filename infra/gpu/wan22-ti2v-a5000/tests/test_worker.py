"""Unit tests for auth, durable jobs, runtime gates, outputs — no GPU, no weights download."""

from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

# Allow `python -m pytest` / unittest from package root or repo root.
ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

os.environ.setdefault("WORKER_ALLOW_INSECURE_TEST", "true")
os.environ["WORKER_AUTH_TOKEN"] = "test-token-with-24-chars-min"
os.environ["INFERENCE_APPROVED"] = "false"
os.environ["MIN_RECOMMENDED_HOST_RAM_GB"] = "48"
os.environ["HOST_RAM_GB_OVERRIDE"] = "64"

from fastapi.testclient import TestClient  # noqa: E402

from worker.asset_library import transfer_to_asset_library, verify_mp4  # noqa: E402
from worker.generate_runner import build_generate_command, map_size  # noqa: E402
from worker.jobs import JobRecord, JobStore  # noqa: E402
from worker.runtime import assess_runtime  # noqa: E402


def _minimal_mp4(path: Path) -> None:
    # Minimal ISO BMFF with ftyp — enough for verify_mp4, not a playable movie.
    path.write_bytes(
        b"\x00\x00\x00\x18ftypisom\x00\x00\x00\x00isomiso2"
        + b"\x00" * 64
    )


class DurableJobsTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.store = JobStore(Path(self.tmp.name) / "jobs")

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_idempotency_and_ownership(self) -> None:
        a = self.store.create(
            owner_id="org-a",
            mode="TEXT_TO_VIDEO",
            prompt="cats",
            idempotency_key="idem-aaaa-001",
        )
        b = self.store.create(
            owner_id="org-a",
            mode="TEXT_TO_VIDEO",
            prompt="cats",
            idempotency_key="idem-aaaa-001",
        )
        self.assertEqual(a.jobId, b.jobId)
        other = self.store.create(
            owner_id="org-b",
            mode="TEXT_TO_VIDEO",
            prompt="dogs",
            idempotency_key="idem-aaaa-001",
        )
        self.assertNotEqual(a.jobId, other.jobId)
        with self.assertRaises(PermissionError):
            self.store.require_owned(a.jobId, "org-b")

    def test_lease_recovery_after_restart(self) -> None:
        job = self.store.create(
            owner_id="org-a",
            mode="TEXT_TO_VIDEO",
            prompt="x",
            idempotency_key="idem-lease-001",
            max_attempts=2,
        )
        self.store.acquire_lease(job.jobId, "worker-1", lease_seconds=1)
        import time

        time.sleep(1.1)
        recovered = self.store.recover_stale_leases()
        self.assertTrue(any(r.jobId == job.jobId for r in recovered))
        fresh = self.store.get(job.jobId)
        assert fresh is not None
        self.assertEqual(fresh.state, "QUEUED")

    def test_cancel_flag(self) -> None:
        job = self.store.create(
            owner_id="org-a",
            mode="TEXT_TO_VIDEO",
            prompt="x",
            idempotency_key="idem-cancel-001",
        )
        cancelled = self.store.request_cancel(job.jobId, "org-a")
        self.assertEqual(cancelled.state, "CANCELLED")
        self.assertTrue(cancelled.cancelRequested)


class RuntimeAndCommandTests(unittest.TestCase):
    def test_runtime_blocks_without_wan_and_weights(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            status = assess_runtime(
                wan_home=Path(td) / "missing-wan",
                weights_dir=Path(td) / "missing-weights",
                min_recommended_host_ram_gb=48,
            )
            self.assertFalse(status.canAttemptInference)
            self.assertFalse(status.generatePyPresent)
            self.assertFalse(status.weightsPresent)
            self.assertIn("INFERENCE_APPROVED", " ".join(status.blockers) + str(status.inferenceApproved))

    def test_host_ram_insufficient_flag(self) -> None:
        os.environ["HOST_RAM_GB_OVERRIDE"] = "25"
        try:
            with tempfile.TemporaryDirectory() as td:
                status = assess_runtime(
                    wan_home=Path(td),
                    weights_dir=Path(td),
                    min_recommended_host_ram_gb=48,
                )
                self.assertEqual(status.hostRamGb, 25.0)
                self.assertIs(status.hostRamSufficientForOfficialOffload, False)
        finally:
            os.environ["HOST_RAM_GB_OVERRIDE"] = "64"

    def test_map_size_and_command(self) -> None:
        self.assertEqual(map_size("16:9", "HD"), "1280*704")
        self.assertEqual(map_size("9:16", "HD"), "704*1280")
        job = JobRecord(
            jobId="wan22-test",
            ownerId="o",
            state="QUEUED",
            progress=0,
            mode="TEXT_TO_VIDEO",
            prompt="Two cats boxing",
            idempotencyKey="idem-cmd-001",
            createdAt=0,
            updatedAt=0,
            durationSeconds=4,
            aspectRatio="16:9",
        )
        cmd = build_generate_command(
            job,
            wan_home=Path("/opt/wan"),
            weights_dir=Path("/models/wan22-ti2v-5b"),
            output_path=Path("/tmp/out.mp4"),
        )
        self.assertIn("generate.py", " ".join(cmd))
        self.assertIn("ti2v-5B", cmd)
        self.assertIn("--t5_cpu", cmd)
        self.assertIn("--convert_model_dtype", cmd)
        self.assertIn("True", cmd)


class AssetLibraryTests(unittest.TestCase):
    def test_missing_output(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            missing = Path(td) / "nope.mp4"
            ok, msg = verify_mp4(missing)
            self.assertFalse(ok)
            result = transfer_to_asset_library(missing, job_id="j1", owner_id="o1", library_dir=Path(td) / "lib")
            self.assertFalse(result.ok)

    def test_verified_transfer(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "src.mp4"
            _minimal_mp4(src)
            result = transfer_to_asset_library(src, job_id="j2", owner_id="owner-1", library_dir=Path(td) / "lib")
            self.assertTrue(result.ok)
            self.assertTrue(Path(result.assetPath).is_file())
            self.assertTrue(Path(result.metadataPath).is_file())


class AuthApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        os.environ["JOBS_DIR"] = str(Path(self.tmp.name) / "jobs")
        os.environ["OUTPUTS_DIR"] = str(Path(self.tmp.name) / "outputs")
        os.environ["ASSET_LIBRARY_DIR"] = str(Path(self.tmp.name) / "assets")
        os.environ["WORKER_ALLOW_INSECURE_TEST"] = "true"
        os.environ["WORKER_AUTH_TOKEN"] = "test-token-with-24-chars-min"
        os.environ["INFERENCE_APPROVED"] = "false"
        # Re-import app store paths by constructing client after env set
        import importlib

        import worker.app as app_mod

        importlib.reload(app_mod)
        self.app_mod = app_mod
        self.client = TestClient(app_mod.app)

    def tearDown(self) -> None:
        self.tmp.cleanup()

    def test_health_unauthenticated(self) -> None:
        r = self.client.get("/health")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertTrue(body["ok"])
        self.assertFalse(body["distinction"]["ffmpegConventionalRendering"])

    def test_generate_unauthorized(self) -> None:
        r = self.client.post(
            "/v1/generate",
            json={
                "mode": "TEXT_TO_VIDEO",
                "prompt": "test",
                "durationSeconds": 2,
                "aspectRatio": "16:9",
                "resolution": "HD",
                "idempotencyKey": "idem-unauth-01",
                "ownerId": "org-a",
            },
        )
        self.assertEqual(r.status_code, 401)

    def test_generate_wrong_token(self) -> None:
        r = self.client.post(
            "/v1/generate",
            headers={"Authorization": "Bearer wrong-token-with-24-chars!!"},
            json={
                "mode": "TEXT_TO_VIDEO",
                "prompt": "test",
                "durationSeconds": 2,
                "aspectRatio": "16:9",
                "resolution": "HD",
                "idempotencyKey": "idem-badtok-01",
                "ownerId": "org-a",
            },
        )
        self.assertEqual(r.status_code, 401)

    def test_generate_refuses_without_approval_even_with_auth(self) -> None:
        r = self.client.post(
            "/v1/generate",
            headers={
                "Authorization": "Bearer test-token-with-24-chars-min",
                "X-Owner-Id": "org-a",
            },
            json={
                "mode": "TEXT_TO_VIDEO",
                "prompt": "test",
                "durationSeconds": 2,
                "aspectRatio": "16:9",
                "resolution": "HD",
                "idempotencyKey": "idem-noappr-01",
                "ownerId": "org-a",
            },
        )
        self.assertEqual(r.status_code, 403)

    def test_job_isolation_between_owners(self) -> None:
        job = self.app_mod.store.create(
            owner_id="org-a",
            mode="TEXT_TO_VIDEO",
            prompt="secret",
            idempotency_key="idem-iso-001",
        )
        r = self.client.get(
            f"/v1/jobs/{job.jobId}",
            headers={
                "Authorization": "Bearer test-token-with-24-chars-min",
                "X-Owner-Id": "org-b",
            },
        )
        self.assertEqual(r.status_code, 403)

    def test_upload_and_output_download(self) -> None:
        import base64

        tiny_png = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
            b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N"
            b"\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        up = self.client.post(
            "/v1/assets/upload",
            headers={
                "Authorization": "Bearer test-token-with-24-chars-min",
                "X-Owner-Id": "org-a",
            },
            json={
                "filename": "still.png",
                "contentBase64": base64.b64encode(tiny_png).decode("ascii"),
                "ownerId": "org-a",
            },
        )
        self.assertEqual(up.status_code, 200)
        staged = Path(up.json()["sourceImageUrl"])
        self.assertTrue(staged.is_file())

        job = self.app_mod.store.create(
            owner_id="org-a",
            mode="TEXT_TO_VIDEO",
            prompt="x",
            idempotency_key="idem-out-001",
        )
        out = Path(self.tmp.name) / "ready.mp4"
        _minimal_mp4(out)
        job.state = "SUCCEEDED"
        job.assetLibraryPath = str(out)
        job.outputPath = str(out)
        job.outputUrl = f"file://{out}"
        self.app_mod.store.save(job)

        denied = self.client.get(
            f"/v1/jobs/{job.jobId}/output",
            headers={
                "Authorization": "Bearer test-token-with-24-chars-min",
                "X-Owner-Id": "org-b",
            },
        )
        self.assertEqual(denied.status_code, 403)

        ok = self.client.get(
            f"/v1/jobs/{job.jobId}/output",
            headers={
                "Authorization": "Bearer test-token-with-24-chars-min",
                "X-Owner-Id": "org-a",
            },
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.headers.get("content-type", "").split(";")[0], "video/mp4")
        self.assertGreater(len(ok.content), 16)


if __name__ == "__main__":
    unittest.main()
