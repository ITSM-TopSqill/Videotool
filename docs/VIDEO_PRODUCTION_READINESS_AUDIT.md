# Video Production Readiness Audit (Commercial SaaS)

**Date:** 26 November 2026  
**Scope:** Eight active categories · Animation DEFERRED  
**Method:** Code inspection — not penetration test.

| Area | Status | Notes / blockers |
| --- | --- | --- |
| Tenant isolation (org/workspace) | VERIFIED WORKING (tests) | RLS / scoped queries; keep regression suite |
| Workspace permissions | IN DEVELOPMENT | Roles exist; granular UI incomplete |
| Job ownership | IMPLEMENTED BUT UNVERIFIED | `ownerId` / org on generation jobs |
| Private asset storage | IMPLEMENTED BUT UNVERIFIED | Storage keys; download auth paths |
| Provider credential management | IMPLEMENTED BUT UNVERIFIED | Env-based; no customer BYOK UI |
| Encrypted tokens at rest | IN DEVELOPMENT / BLOCKED | Rely on host secrets — document threat model |
| Voice/likeness consent | NOT STARTED | Blocker before avatar/clone |
| Model licensing compliance | IN DEVELOPMENT | Docs exist; legal sign-off missing |
| Customer data privacy | IN DEVELOPMENT | Need retention/DPA posture for GPU vendors |
| Credit reserve/settle | VERIFIED WORKING (code) | Usage ledger; not payment processor |
| Cost limits / spend caps | PARTIAL | A40 preflight + approval flags; no global product governor UI |
| Retries / job recovery | IMPLEMENTED BUT UNVERIFIED | Leases, cancel, retry paths |
| GPU queue security | IMPLEMENTED BUT UNVERIFIED | Bearer worker token; must stay server-only |
| Monitoring / failure alerts | NOT STARTED | No production alerting pack |
| In-app generative E2E | BLOCKED | No standing worker |
| Professional quality | BLOCKED | Not QUALITY VERIFIED |
| Animation | DEFERRED | |

## Production blockers (must clear before “commercially ready”)

1. Live owned or hosted generative path with approval + monitoring.  
2. Consent system for likeness/voice.  
3. Legal review of model/API ToS for SaaS redistribution.  
4. ASR/TTS if claiming podcasts/presenters professionally.  
5. True editor honesty (don’t claim NLE until built).  
6. QA scorecards with inspected outputs.  
7. Incident/runbook + cost governor.  
8. Funding beyond $25 lifetime pilot auth for sustained ops.

## Verdict

**Not production-ready** as a professional multi-category generative SaaS.  
**Ready as:** conventional assembly studio + gated AI scaffolding + honest status reporting.
