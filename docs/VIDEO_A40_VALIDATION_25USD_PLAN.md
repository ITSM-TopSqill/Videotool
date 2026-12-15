# $25 hard-capped A40 validation programme — read-only inspection + costed plan

**Status:** Phase 1–2 were read-only at inspect time. **Later:** careful A40 Pod `72hxu8p6mvsfv6` ran T2V+I2V and was terminated — see `VIDEO_SPEND_LEDGER.md` and `wan-a40-care-SUCCESS.json`. Figures below are the **pre-care baseline snapshot**.  
**Authority:** User authorized lifetime ≤ **USD $25** including prior A40 pilot.  
**SKU policy:** **A40 only.** Do not auto-substitute L40 or any other GPU.  
**Inspected at:** 2026-11-26 (live RunPod MCP).

---

## Phase 1 — Live account inspection (read-only)

| Item | Live result |
| --- | --- |
| Account | `user_3MdC5wkFF2dKO8iFfHbKhBlgBmC` |
| Billing mode | **PREPAID** |
| Balance | **$9.657850213** |
| Pods (incl. cluster) | **[]** — 0 running / stopped |
| Queued pods | **[]** |
| Network volumes | **[]** |
| Global volumes | **[]** |
| Serverless endpoints | **[]** |
| Registry credentials | **[]** |
| Network-volume billing (7d) | **$0** (0 volumes) |
| Lifetime billed (14d window) | **$0.3421497856907081** — all on 2026-11-26 |
| Pilot GPU component | $0.3294183041143697 |
| Pilot pod-disk component | $0.01273148157633841 |
| Storage standard / HP / serverless / endpoints | **$0** |

### Previous A40 pilot release check

| Check | Result |
| --- | --- |
| Pod `n9sw7hb8prrds8` | Not present (fully terminated) |
| Paid storage left behind | **None** |
| Weights still on RunPod | **No** — no volumes; must re-download if a new Pod is created |
| Local evidence preserved | Yes — `.local-media/video-acceptance/wan-a40-*` (not overwritten) |

### A40 availability and price (live — do not use historical assumptions)

| Cloud | Price / GPU-hr | Stock now |
| --- | --- | --- |
| **Secure** | **$0.59** | **LOW** on CUDA **13.2** hosts (queries showed **CA-MTL-1** and/or **EU-SE-1**) |
| Community | Catalog lists $0.35 but `communityCloud: false` / `communityPricePerGpuHr: null` | **Not usable for A40** |
| Serverless A40 catalog | $1.22/hr | **Out of scope** — programme uses owned Pod worker, not public endpoints |

**CUDA note:** Exact CUDA **12.8** stock probe returned **Out**. Live Secure stock is on **13.2** hosts. Create must use `gpu.minCudaVersion: "12.8"` so placement can land on ≥12.8 (including 13.2). Pilot image `runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404` is expected to run on newer drivers, but **first boot must prove CUDA/PyTorch before long downloads**.

### Storage / other charges (public RunPod pricing; no volume exists yet)

| Charge | Rate | Programme impact |
| --- | --- | --- |
| Container disk (running) | $0.10/GB/mo | Small while Pod runs; erased on stop |
| Volume disk running / idle | $0.10 / $0.20 GB/mo | Avoid leaving stopped Pods with large disks |
| Network volume standard | $0.07/GB/mo (&lt;1 TB) | 80 GB ≈ **$0.187/day** |
| High-performance NV | $0.14/GB/mo | Not required for this programme |
| Ingress / egress | **$0** per RunPod docs | No transfer fee line item |
| Public video endpoints | N/A | **Forbidden** for this programme |

### Model / Docker accessibility

| Asset | Status |
| --- | --- |
| Wan 2.2 TI2V-5B weights on RunPod | **Not present** (no volume) |
| Docker image from pilot | Pull again from registry on new Pod (`runpod/pytorch:1.0.2-cu1281-torch280-ubuntu2404` or owned worker image) |
| Local pilot MP4s / hashes | Preserved under `.local-media/video-acceptance/` |

---

## Hard budget envelope

| Bucket | Cap | Notes |
| --- | --- | --- |
| Prior pilot (locked) | **$0.34215** | From live `list-billing` |
| New GPU compute | ≤ **$15.00** | A40 Secure @ **$0.59/hr** |
| Storage / infra | ≤ **$4.00** | Prefer same-day volume delete |
| Contingency (protected) | ≤ **$5.66** | Do not spend unless necessary charge identified |
| Lifetime total | ≤ **$25.00** | Prior + new |

| Constraint | Value |
| --- | --- |
| Auth remaining | **$24.65785** |
| Prepaid balance now | **$9.65785** |
| Full $15+$4 plan needs | Balance top-up **or** reduced scope |
| Max GPU hours @ $0.59 (GPU bucket only) | **$15 / $0.59 ≈ 25.4 h** theoretical |
| Max GPU hours from **current balance** if all spent on GPU | **≈ 16.4 h** (leaves $0 — unsafe) |
| **Safe GPU hours without top-up** (leave ≥$2 balance + avoid contingency) | **≈ 8–10 h** (~$4.72–$5.90 GPU) |

**Guard rule before any create:**  
`projected_new_spend + 0.34215 ≤ 25` **and** `projected_new_spend ≤ balance − $1.00 floor` **and** contingency remains untouched unless an explicit necessary charge is logged.

---

## Phase 2 — Itemized cost estimate (owned worker only)

### Recommended execution envelope (fits current balance; no top-up required)

| Line | Estimate | Cap check |
| --- | --- | --- |
| Pod create + image pull | 0.25–0.40 h | GPU |
| Clone Wan + download ~31.8 GiB weights | 0.40–0.75 h | GPU |
| Deps / worker health | 0.25–0.40 h | GPU |
| T2V acceptance (`frame_num` 121 preferred) | 0.25–0.45 h | GPU |
| I2V with **real** reference still | 0.25–0.45 h | GPU |
| In-app path: submit / progress / cancel / retry / import | 0.40–0.80 h | GPU |
| Evidence copy + terminate | 0.15–0.25 h | GPU |
| **GPU subtotal (clean path)** | **≈ 2.0–3.5 h → $1.18–$2.07** | ≪ $15 |
| **GPU worst case (slow HF + 1 retry set)** | **≈ 6–8 h → $3.54–$4.72** | ≪ $15 |
| Network volume 80 GB × 1 day (optional) | ≈ **$0.19** | ≪ $4 |
| Or ephemeral workspace only (re-download next time) | **$0** persistent | Prefer if same-day finish |
| Container/volume disk while running | ≈ **$0.05–$0.20** | Storage bucket |
| Contingency | **$0** planned | Keep **$5.66** intact |
| **Expected new spend** | **≈ $1.50–$5.00** | |
| **Worst-case new (this reduced plan)** | **≤ $7.00** | Still under balance |
| **Worst-case lifetime** | **≤ $0.34 + $7.00 = $7.34** | ≪ $25 |

### Maximum safe runtime (planning number)

- At **$0.59/hr**, with **$5.00** hard GPU stop for this session: **≈ 8.47 hours**.
- Soft stop at **6.0 hours** (~$3.54) after evidence captured.
- Hard abort if balance would fall below **$2.00** or lifetime projection &gt; **$25**.

### Scope reduction if A40 stock disappears mid-plan

1. Drop optional network volume (ephemeral only).  
2. Cap to **one** T2V + **one** I2V (no extra retry gens).  
3. Prefer `frame_num` 81 before 121 if time burns.  
4. **Never** switch to L40/other SKU without a new user authorization.

---

## Phase 3 — Prioritized validation cases (after explicit go)

| # | Case | Success criteria | Not claimed if pass |
| --- | --- | --- | --- |
| V1 | A40 env verify | `/health` CUDA + weights present; host RAM ≥50 GB | Nine modes |
| V2 | Genuine T2V | Owned-worker job → real MP4; hash + ffprobe | All categories |
| V3 | Genuine I2V | Real product/photo still (no geometric placeholder) | Pro quality |
| V4 | Browser→app→worker→library | Job ownership headers; asset import checksum | Full studio |
| V5 | Cancel / retry | Cancel before SUCCEEDED; retry settles usage honestly | — |
| V6 | Multi outputs in budget | ≥2 clips preserved | Nine modes |
| V7 | Visual/tech inspect | Prompt adherence notes; motion; artifacts; fps; WxH; codec | “Professional verified” only if scorecard passes |
| V8 | Cleanup | Pod terminated; volumes deleted; billing delta recorded | — |

**Honest boundary:** Passing V2–V5 validates the **owned Wan T2V/I2V path**, not all nine production categories or nine modes.

---

## Phase 4 — Spending guard (must be active before create)

1. Record baseline: balance, pods=[], volumes=[], prior spend **$0.34215**.  
2. Session hard stop: new spend ≤ **$7.00** (reduced plan) unless user raises with top-up.  
3. Lifetime: prior + new ≤ **$25.00**.  
4. Contingency **$5.66** untouched unless a necessary charge is identified and logged.  
5. No automatic expensive retries; one controlled retry max per failed job.  
6. Save evidence **before** terminate/delete.  
7. Terminate Pod and delete network volume the **same session**.  
8. Abort immediately if A40 stock → NONE at create time, or CUDA boot fails before weight download.

---

## Phase 5 — Provisioning gate (this pass)

| Gate | Status |
| --- | --- |
| Costs known for A40 Secure + storage rates | **Yes** |
| A40 Secure available | **LOW** (CUDA 13.2 hosts) — usable with caution |
| Weights already on persistent storage | **No** — download required |
| Hard budget guard enforceable | **Yes** (balance + lifetime math) |
| Prepaid covers full $15+$4 without top-up | **No** — use reduced plan or top up first |
| L40 auto-fallback | **Forbidden** |
| **Provision now?** | **NO — awaiting explicit go on this plan** |

### Expected evidence artifacts (when executed)

- New SUCCESS / AUDIT / INDEPENDENT-VERIFY JSON under `.local-media/video-acceptance/`
- T2V/I2V MP4s + sha256 + ffprobe
- Balance before/after + `list-billing` delta
- Pod id, data center, hourly rate, terminate confirmation
- App job ids proving ownership / cancel / import (if in-app path run)

### Cleanup plan

1. Download all MP4s + logs to local evidence dir.  
2. `pod-action` stop/terminate.  
3. `delete-network-volume` if created.  
4. Re-read `list-pods` / `list-network-volumes` / `get-balance`.  
5. Write cleanup section into SUCCESS JSON.

---

## Decision required from user (before any paid create)

Reply with explicit go if you want to proceed with the **reduced A40 plan** (expected ~$1.50–$5 new; worst ≤~$7; lifetime ≪ $25), including:

1. Confirm **A40 Secure only** (no L40).  
2. Confirm **weights re-download** is authorized (no persistent volume today).  
3. Optional: authorize **80 GB network volume** same-day (~$0.19) to avoid re-download on a second session.  
4. Optional: **top up prepaid** if you want the full $15 GPU / $4 storage envelope instead of the reduced plan.
