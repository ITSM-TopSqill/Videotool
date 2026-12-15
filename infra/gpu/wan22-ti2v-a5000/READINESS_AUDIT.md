# Wan 2.2 TI2V owned worker — readiness audit

**Audit / remediation date:** 2026-11-25  
**Spend:** none (no Pod, no weight download, no paid API).  
**Overall for Secure A5000 (25 GB RAM): BLOCKED**  
**Items 3, 6, 7: PASS** after local remediation.

| # | Item | Verdict |
| --- | --- | --- |
| 1 | Checkpoint / license / commercial use | **PASS** |
| 2 | A5000 host-RAM / offload realism | **BLOCKED** — see `HOST_RAM_ANALYSIS.md` |
| 3 | Docker / CUDA / PyTorch / Wan deps | **PASS** (pins + Dockerfile; image not built on this laptop) |
| 4 | Download size / disk / startup | **PASS** |
| 5 | Cost surface | **PASS** |
| 6 | Security / durable jobs / outputs | **PASS** |
| 7 | Real generate.py integration (not stub) | **PASS** (wired; **not executed**) |
| 8 | Minimal T2V+I2V acceptance defined | **PASS** (not executed) |
| 9 | Nothing activated | **PASS** |

## Remediation summary (this pass)

### Item 3 — runtime
- `Dockerfile` uses CUDA **12.1.1 devel**, torch **2.4.1+cu121**, flash-attn, pinned Wan2.2 SHA `1ea34ff…` via GitHub archive (code only).
- Pins documented in `DEPENDENCIES.md` / `worker/requirements-ml.txt`.
- Docker CLI absent on audit laptop → **build not executed here**.

### Item 6 — security & durability
- Mandatory bearer auth (`WORKER_AUTH_TOKEN`).
- Durable JSON job store with owner isolation, idempotency, leases, cancel, restart recovery.
- Verified MP4 copy into `ASSET_LIBRARY_DIR`.
- App client requires server-side token + `ownerId`; token never for browsers.

### Item 7 — inference integration
- `generate_runner.py` invokes official `generate.py` with `--task ti2v-5B --offload_model True --convert_model_dtype --t5_cpu`.
- Removed `WAN_GENERATE_ENABLED` enablement myth.
- Clear 403/503 when approval, weights, Wan code, CUDA, or host RAM missing.
- FFmpeg is not used as a stand-in for AI in this worker.

### Item 2 — host RAM
- Official offload can keep **T5 (~10.6 GiB) + DiT (~18.6 GiB)** on CPU ≈ **29.2 GiB** parameters.
- Secure A5000 **25 GB RAM** → **not viable**.
- Recommend **≥48 GB** system RAM; Secure 4090 lists **41 GB RAM @ $0.89/hr** (+$0.62 vs A5000) — still marginal. **Not rented.**

## Tests

```text
python -m pytest infra/gpu/wan22-ti2v-a5000/tests/test_worker.py -q   # 13 passed
npx tsx --test tests/gpu-infra.test.ts                                 # 5 passed
```

## Spend approval

**Not requested.** A5000 Secure (25 GB RAM) must not be approved. Any higher-RAM host needs a new explicit approval. Proposed **$8** pilot remains a proposal only.
