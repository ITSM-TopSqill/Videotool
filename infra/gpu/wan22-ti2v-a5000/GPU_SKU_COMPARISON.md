# GPU selection assessment — Wan 2.2 TI2V owned worker (no spend)

**Date:** 2026-11-25  
**Constraint:** No Pod, rental, weight download, credits, or paid activation.  
**Recommendation:** **RunPod Secure Cloud L40 (48 GB VRAM / 94 GB RAM @ $0.82/hr)**  
**Spending approval:** **not requested** — evidence only.

Prices from [runpod.io/pricing](https://www.runpod.io/pricing) (Secure Cloud column, listed 2026-11-25). Re-verify in console before any future approval.

---

## 1. Official Wan 2.2 TI2V-5B memory requirements

| Requirement | Source | Value |
| --- | --- | --- |
| Task / sizes | Wan README / HF card | `ti2v-5B`, `1280*704` or `704*1280`, 24 fps |
| Official single-GPU floor | README | **≥ 24 GB VRAM** with `--offload_model True --convert_model_dtype --t5_cpu` |
| Drop offload for speed | README | Only when **≥ 80 GB VRAM** |
| Runtime claim | README | ~5 s 720p **under ~9 min** on consumer GPU |
| Peak VRAM (measured, third-party) | MindrLabs I2V on RTX 4090 | **≈ 23.9 GiB** (needs `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True`) |
| Host RAM (our analysis) | `HOST_RAM_ANALYSIS.md` | T5+DiT CPU residency ≈ **29.2 GiB**; practical **≥ 48 GB**; comfortable **≥ 64 GB** |
| Weights on disk | HF listed artifacts | ≈ **31.8 GiB** (plan **80–100 GB** volume) |

Worker default: `MIN_RECOMMENDED_HOST_RAM_GB=48` — hosts below this get **503** before `generate.py`.

---

## 2. Candidate matrix (Secure Cloud unless noted)

| SKU | VRAM | System RAM | vCPU | Secure $/hr | Host RAM vs ≥48 | VRAM vs ~24 peak | Pilot fit ($8) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ~~A5000 (blocked)~~ | 24 | **25** | 9 | 0.27 | **FAIL** | Edge | N/A |
| **A40** | 48 | **50** | 9 | **0.59** | Marginal (≈+2 GB) | Comfortable | ~13.5 h GPU |
| **RTX A6000** | 48 | **50** | 9 | **0.69** | Marginal | Comfortable | ~11.6 h |
| **L40** ★ | 48 | **94** | 8 | **0.82** | **PASS** (+46 GB) | Comfortable | ~9.7 h |
| **RTX 4090** | 24 | **41** | 6 | **0.89** | **FAIL** practical floor | Edge (OOM risk on VAE) | ~9.0 h |
| **Vast.ai GB200** | ~185 | ~239–245 | ~36 | **~$8.13–9.42** | PASS | Overkill | **~0.9–1.0 h only** |

★ = recommended first GPU for our owned worker.

### Host RAM / VRAM detail

| SKU | Peak VRAM headroom | Host RAM headroom | Risk notes |
| --- | --- | --- | --- |
| A40 | High (48−24) | Thin (50−48) | Cheapest 48 GB card; OS/PyTorch spikes can still thrash |
| A6000 | High | Thin (50−48) | Same RAM profile as A40; Ampere workstation class |
| **L40** | High | **Large (94−48)** | Ada datacenter; safest host-RAM margin in this set |
| 4090 | **~0–0.1 GB** | Below practical (41) | Documented 24 GB OOMs without expandable segments; 3090 issue #90 |
| GB200 | Huge | Huge | Wrong cost class; ARM/CUDA stack risk for our x86 Dockerfile |

---

## 3. CUDA / PyTorch / Docker compatibility

Our image (`Dockerfile`): **CUDA 12.1.1 devel**, **torch 2.4.1+cu121**, flash-attn, Wan2.2 SHA `1ea34ff…`, x86_64 assumed.

| SKU | Compatibility assessment |
| --- | --- |
| A40 / A6000 | Ampere — well supported by CUDA 12.1 / torch cu121 |
| **L40** | Ada Lovelace datacenter — supported by CUDA 12.1 / cu121; good match for current pins |
| 4090 | Ada consumer — supported; VRAM/RAM profile is the problem, not CUDA |
| Vast GB200 | Grace Blackwell + listings show **CUDA 12.4 ARM** images — **not drop-in** for our Ubuntu/x86 flash-attn build; would need a separate ARM Dockerfile and re-validation |

---

## 4. Expected inference performance (planning, not measured by us)

| SKU | Expected vs official “&lt;9 min / 5 s @720p” | Notes |
| --- | --- | --- |
| A40 / A6000 | Likely similar order (~several–10+ min) with offload | Older Ampere; still use official offload flags on 48 GB (&lt;80 GB) |
| **L40** | Likely **as good or better** than A40 for same flags | Newer Ada; 48 GB still keeps offload on (official drop-offload only ≥80 GB) |
| 4090 | Community median ≈ **8.8 min** I2V (526 s) | Matches card claim when it fits; VRAM knife-edge |
| GB200 | Would be fast if stack works | Irrelevant: burns entire $8 pilot in ~1 hour before weights+smoke |

We have **no owned measured MP4** yet on any SKU.

---

## 5. Current prices (reference)

### GPU (Secure Cloud)

| SKU | $/hr |
| --- | --- |
| A40 | 0.59 |
| RTX A6000 | 0.69 |
| L40 | 0.82 |
| RTX 4090 | 0.89 |
| Vast.ai GB200 (marketplace) | ~8.13–9.42 (+ bandwidth on some listings) |

### Storage (Runpod Pods docs)

| Type | Rate |
| --- | --- |
| Network volume &lt;1 TB | **$0.07 / GB / mo** |
| Container disk (running) | $0.10 / GB / mo |
| Volume disk stopped | $0.20 / GB / mo |
| Ingress / egress | **$0** (GPU time still paid while downloading) |

Recommended: **80 GB** network volume ≈ **$5.60 / mo** (~$0.19 / day).

---

## 6. $8 pilot cost envelope (planning only)

Assumptions: ≤8 GPU hours including install/download/2 gens/retries; 80 GB network volume for 3 days; destroy Pod same day if possible.

| SKU | 8 h GPU | Vol 3 d | ≈ total | Fits $8? | Notes |
| --- | --- | --- | --- | --- | --- |
| A40 | 4.72 | 0.56 | **~5.3** | Yes | Cheapest; RAM marginal |
| A6000 | 5.52 | 0.56 | **~6.1** | Yes | Same RAM risk as A40 |
| **L40** | 6.56 | 0.56 | **~7.2** (+0.8 contingency ≈ **8.0**) | **Yes, tight** | Best reliability in budget |
| 4090 | 7.12 | 0.56 | **~7.7** | Tight | Worse technical fit |
| GB200 | ≥8.13 for **1 h** | +BW | **Exceeds $8** for a real setup | **No** | Not a pilot SKU |

Clean-path floor on L40 (~4 h + same-day volume cleanup): ≈ **$3.30–$4.00**.

---

## 7. Best reliable price/compatibility balance

**Winner: RunPod Secure Cloud L40.**

Why L40 over the others:

1. **Host RAM 94 GB** clears our **≥48 GB** practical floor with large margin (A40/A6000 sit at **50 GB** — only ~2 GB above the floor).
2. **48 GB VRAM** removes the 24 GB knife-edge (4090/A5000) that already shows VAE OOM reports.
3. **$0.82/hr** still fits the **$8** pilot with ~9–10 GPU hours — cheaper than 4090, far cheaper than GB200.
4. **CUDA 12.1 / torch cu121** aligns with our existing Dockerfile (no ARM rewrite).
5. Stays on **RunPod Secure Cloud** + network volumes (already in our architecture).

**Not recommended as first pilot**

| SKU | Why not first |
| --- | --- |
| A40 | Attractive price; **50 GB RAM too thin** for a first owned-worker smoke |
| A6000 | Same RAM profile as A40, higher $/hr |
| 4090 | **41 GB RAM** + **24 GB VRAM edge** — fails our reliability bar |
| Vast GB200 | **~$9/hr**, ARM/CUDA mismatch, burns $8 in ≤1 h, overkill for TI2V-5B |

**Is L40 the most suitable first GPU for our actual Wan worker?**  
**Yes** among the compared options: it is the only RunPod Secure SKU here that is simultaneously (a) host-RAM comfortable, (b) VRAM comfortable, (c) CUDA-compatible with our image, and (d) affordable inside the $8 proposal.

---

## Ranking (reliability × pilot economics)

1. **L40** — recommended  
2. A40 — budget runner-up if L40 unavailable (accept thin RAM risk)  
3. A6000 — similar to A40, worse price  
4. 4090 — do not use for first pilot  
5. Vast GB200 — reject for this experiment  

A5000 remains **BLOCKED**. A40-as-fallback language in older docs is superseded for *first* pilot by L40; A40 remains a cheaper secondary only if L40 stock is unavailable and thin RAM is explicitly accepted.
