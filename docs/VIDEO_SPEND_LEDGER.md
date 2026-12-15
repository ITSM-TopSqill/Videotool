# Video Module spend ledger (lifetime ≤ $25)

**Authority:** Full Video Module completion authorization with hard lifetime cap **USD $25**.  
**No auto top-up. No alternate payment method. No L40 required replacement.**

| Timestamp (UTC) | Event | Delta USD | Lifetime spent | Prepaid balance | Pods/volumes | Notes |
| --- | --- | ---: | ---: | ---: | --- | --- |
| 2026-11-26 | Prior A40 pilot (billed) | +0.34215 | 0.34215 | 9.65785 (after) | 0 / 0 | Preserved evidence; Pod terminated |
| 2026-11-26T09:30Z | Pre-op inspection (this session) | 0 | 0.34215 | **9.657850213** | 0 / 0 | A40 Secure $0.59/hr, stock LOW (CUDA 13.2, CA-MTL-1 / EU-SE-1) |
| 2026-11-26T09:41:28Z | Created Pod `72hxu8p6mvsfv6` A40 Secure EU-SE-1 | accruing @ **$0.59/hr** | 0.34215+ | ~9.66 start | 1 / 0 | Soft stop ≤$1.20 (~2h); hard ≤$1.77 (~3h); no network volume |
| 2026-11-26T10:16Z | Terminated `72hxu8p6mvsfv6` after T2V+I2V evidence | **+0.33333** | **0.67548** | **9.3245180018** | **0 / 0** | Care session under soft stop; see `wan-a40-care-SUCCESS.json` |
| 2026-11-26T11:42Z | Stages 3–5 + NLE/QA **user-approved**; A40 Secure stock **Out** | 0 | **0.67548** | **9.3091022138** | **0 / 0** | No Pod created; product scaffolding continued at $0 |
| 2026-11-26T12:30Z | NLE+media QC increment; A40 Secure CUDA 13.2 **Low** @ $0.59 | 0 | **0.67548** | ~9.31 | **0 / 0** | Stock check only — **no provision** per no-spend policy |
| 2026-11-26T14:00Z | Xfade/keyframes + Wan Layer C packets; A40 13.2 **Low** | 0 | **0.67548** | **9.3091022138** | **0 / 0** | Reused care Wan samples; worker env unset — **no new Pod** |
| 2026-11-26T14:20Z | Layer C UI/API + QC hash binding; A40 13.2 **Low** | 0 | **0.67548** | **9.3091022138** | **0 / 0** | No Pod; no human QUALITY VERIFIED yet |
| 2026-11-27T07:50Z | Human Layer C on care Wan T2V/I2V + NLE polish | 0 | **0.67548** | ~9.31 | **0 / 0** | Frame review only; sample-scoped QV; **no Pod** |

## Caps

| Bucket | Cap USD | Used | Remaining |
| --- | ---: | ---: | ---: |
| Lifetime total | 25.00 | 0.67548 | 24.32452 |
| Contingency (protected) | 5.66 | 0 | 5.66 |
| New GPU compute | 15.00 | 0.33333 | 14.66667 |
| Storage / infra | 4.00 | 0 | 4.00 |
| **Spendable without top-up** | min(balance−$1 floor, auth) | — | **≈ 8.32** |

## Guard rules

1. Before create: `prior + projected_worst ≤ 25` and `projected_worst ≤ balance − 1.00`.
2. Prefer A40 Secure @ live catalog price; never auto-swap L40.
3. Abort if A40 stock NONE or worst-case unbounded.
4. Save evidence before terminate; delete volumes same session.
5. If prepaid insufficient for next paid op → continue no-cost work + funding request (do not purchase credits).
