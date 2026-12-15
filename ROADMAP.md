# Universal AI Studio: Development Roadmap

This roadmap turns [the product vision](./PRODUCT_VISION.md) and the [permanent product directive](./PERMANENT_PRODUCT_DIRECTIVE.md) into small, end-to-end stages. Universal support is the product foundation from the beginning; industry packs extend the platform and never determine who can use it. Technology independence and progressive ownership of the AI stack are permanent requirements. There are no date promises yet. Each phase has dependencies and a completion milestone instead.

## Permanent delivery and requirement tracking

[REQUIREMENT_CHECKLIST.md](./REQUIREMENT_CHECKLIST.md) is the cumulative acceptance checklist for this roadmap, [PRODUCT_VISION.md](./PRODUCT_VISION.md), [PERMANENT_PRODUCT_DIRECTIVE.md](./PERMANENT_PRODUCT_DIRECTIVE.md), [MULTIMODAL_CREATION_REQUIREMENTS.md](./MULTIMODAL_CREATION_REQUIREMENTS.md), [docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md](./docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md), and later user clarifications. Requirements remain visible if difficult, hardware-limited, or provider-dependent. Every item must reach **Verified working** or be explicitly **Blocked by hardware, external dependency or approval** with the concrete dependency and work bucket (local now / hardware / training / GCP / approval). “Implemented” alone is not product acceptance. Never label conventional media processing as AI.

**Active phase (26 Nov 2026 Video-Only Directive):** concentrate **exclusively on AI Video Studio**. Other modules (Design/Creative, Brochure, Presentation-as-studio, Content-as-studio, Template, Calendar/Campaigns, Social Publishing/Analytics, Industry Manager expansion) are **on hold** — preserve existing code, do not expand (`docs/VIDEO_ONLY_PHASE.md`). Long-term customer delivery order is unchanged but deferred. Continue Video until nine production categories, nine modes, planner→edit→generate→timeline→export, and authentic capability matrix are complete and tested. **A40 pilot is the reference; L40 is not a required milestone.** No new GPU spend without fresh authorization.

Current delivery evidence (18 November 2026): Creative Studio supports same-workspace saved-creative inputs with source-reference deletion protection and pointer-dragged layers. Brochure Studio supports page reorder/duplication and a bounded DOCX upload/import flow that persists editable pages and source-asset usage. Automated file, PostgreSQL, lint, TypeScript, and production-build evidence is recorded in [DEVELOPMENT_REPORT.md](./DEVELOPMENT_REPORT.md). Browser visual/interaction review, PDF/PPTX text import, and the other checklist items remain open; these are partial workflows, not completed studios.

## Mandatory architecture principles

1. **Technology ownership:** own orchestration, pipelines, registry, jobs, evaluation, and progressively proprietary models. Open weights bootstrap; paid providers are optional adapters only ([PERMANENT_PRODUCT_DIRECTIVE.md](./PERMANENT_PRODUCT_DIRECTIVE.md)).
2. **Replaceability:** any model or provider can be swapped without redesigning product APIs, UX, or data models. License/commercial-use review is required per external model.
3. **Work classification:** do not drop requirements for weak hardware. Tag each gap as local-now, hardware, training/fine-tune, future GCP, or explicit approval.
4. **Universal onboarding:** customers can choose any available industry, **General Business**, or **Custom Industry**. No industry pack is mandatory. The example industry list is not an allowlist.
5. **Universal content engine:** core content creation, brand management, campaigns, and publishing workflows must work without depending on an industry pack.
6. **Industry independence testing:** test every new industry pack against the universal core. Verify that it adds no hard-coded assumptions or dependencies and that the core still works when the pack is absent or disabled.
7. **Universal core first:** shared features serve businesses, agencies, creators, and organizations across industries; no single industry defines the data model, UI, prompts, or default workflow.
8. **Independent packs:** industry-specific terminology, templates, workflows, content rules, compliance notes, and optional fields live behind a versioned pack contract. Packs do not change the meaning of core records.
9. **Optional connectors:** CRM, lead-generation, marketing, and business-system connectors are separate, customer-controlled modules. Social networks are publishing destinations, not lead sources.
10. **Full-stack vertical slices:** deliver each capability with its frontend, backend, persistence, authorization, and relevant loading, empty, success, and error states together. A UI-only screen is not a working feature.
11. **Honest costs and claims:** review provider costs, data policies, platform permissions, and cloud spending. Clearly label manual, prototype, conventional processing, and connected AI behavior. No spend without approval.

## Feature-by-feature implementation contract

Develop one feature as a complete vertical slice before moving to the next. Do not build the entire frontend first and postpone backend work. For every feature, implement and connect:

1. **Frontend:** the screens, controls, and user interactions for that feature.
2. **Backend:** the APIs and business rules that perform the requested work.
3. **Database:** the required models, migrations, and persisted data.
4. **Security:** authentication and tenant-level authorization on every applicable request and data operation.
5. **User feedback:** loading, empty, error, and success states that reflect the real backend result.
6. **Verification:** automated tests for business logic and API/data behavior, plus end-to-end checks of the user journey where practical. Tenant isolation and industry independence must be covered by automated checks where practical.

A feature is complete only when its UI, backend, and database work together and its access and error paths have been verified. Mock data may be used for early exploration when necessary, but it must be labeled, must not be presented as live behavior, and must be replaced before the feature is accepted as complete.

## Current implementation progress (November 2026)

- Safe localStorage project import is implemented. It copies records into the selected workspace in bounded batches, uses the old local ID to prevent duplicates, reports invalid rows, and retains the browser originals after success or failure.
- The first Content Studio slice now supports manual authoring and an optional provider-backed first draft. It links to workspace-owned projects and brand profiles, persists generation context and provider usage metadata, and keeps generation disabled when no provider is selected.
- Local testing uses an explicitly labeled deterministic development demo or an optional loopback-only Ollama adapter. Neither requires a paid provider. The demo cannot run in production. Adapter and PostgreSQL tenant tests are included.
- The first Design/Template Studio slice supports editable, workspace-saved multi-page brochures, carousels, and presentations, starter visual styles, live previews, and editable HTML download/print output. The export status has since advanced; see the current implementation evidence below.
- Template Studio has categorized/searchable templates and workspace-saved reusable creative/document templates. PDF, DOCX, and PPTX exporters are now implemented and structurally verified; Office/LibreOffice visual rendering remains unverified.
- Video Studio stores workspace-owned, versioned creative briefs, research notes, scripts, ordered/rearrangeable scenes, voice/presenter/subtitle/music/brand settings, and render requests. Idempotency, cancel/retry transitions, role checks, and tenant isolation are PostgreSQL-tested.
- The Video Studio lists and persists all nine cumulative creation modes (all original modes plus Image Sequence-to-Video). AI generation is displayed separately from conventional assembly; no mode is silently removed or described as AI generated by FFmpeg.
- **Video Studio Phase A (UI shell) + Phase B timeline UX (25 Nov 2026):** premium `vs-*` creative workspace (rail / preview / timeline with zoom+playhead / inspector / toolbar). Spec and acceptance statuses: [docs/VIDEO_STUDIO_FEATURE_SPEC.md](./docs/VIDEO_STUDIO_FEATURE_SPEC.md). Generative AI remains **blocked** — ≤$8 Secure L40 Wan pilot is authorized but waiting on `RUNPOD_API_KEY` + genuine validated MP4s (current spend $0). Browser QA of the new shell is still open.
- AI video generation has its own asynchronous provider contract and capability types, separate from FFmpeg. No AI video provider is configured. Text-to-Video, Image-to-Video, Video-to-Video, enhancement, automatic repurposing, presentation-to-video, and generated product-marketing scenes remain provider-dependent or unfinished; see the detailed status of every mode in `REQUIREMENT_CHECKLIST.md`.
- Creative Studio now has a workspace-backed editable marketing-creative workflow: universal campaign brief, industry/audience/language/location/tone/style/platform controls, brand profile and shared image selection, safe built-in font choices, color/layout editing, and private PNG export into the shared library. Source and output asset usage references are kept with each saved creative. This is conventional local composition, not AI image generation.
- Brochure and Presentation documents can now select up to four current workspace images per page from the same shared library. The private page preview displays them, save/update/duplicate/delete keeps `BROCHURE` or `PRESENTATION` usage references synchronized, and cross-workspace image IDs are rejected. Existing documents and templates migrate in application code by treating absent page-image lists as empty.
- An optional loopback-only ComfyUI adapter supports Text-to-Image and workflows with an `{{INPUT_IMAGE}}` slot, validates exact PNG dimensions, and reports live availability. Creative Studio persists workspace-scoped jobs with idempotency keys, progress, bounded retries, expiring leases, and private shared-asset outputs. PostgreSQL-backed tests cover idempotency, tenant access, claims, expired leases and stale-worker updates. No ComfyUI service/model is installed/configured here, so real generation remains unavailable and has not been tested on an actual model. No paid provider is connected.
- Long-running AI image work no longer runs inside a web request. A separately started local worker claims persistent PostgreSQL jobs through the queue boundary, uses a restricted database role for job metadata, and uses tenant-scoped application transactions for customer content. Per-job/per-variation seeds plus workspace hash reuse support recovery between image save and job update for deterministic workflows. The `image:worker` script is opt-in; its deployment-specific role must be configured separately.
- Image-generation assessment and evidence: this Windows laptop has 8 GB RAM (~0.78 GB free at sampling), Intel Iris Xe shared-memory graphics, and no ComfyUI/model/runtime. Local generation is not considered practically supported or verified here; no model weights were downloaded. Candidate licenses/storage and non-activated fal estimates are recorded in `DEVELOPMENT_REPORT.md`. Prisma generation, lint, TypeScript, 26 unit tests, PostgreSQL tenant integration, and production build passed for the persisted worker workflow. One FFmpeg integration test is skipped because its binaries are absent. Actual provider generation remains a separate pending milestone.
- PostgreSQL tests cover creative create/edit/duplicate/delete, source/output usage references, same-workspace image/brand validation, and RLS hiding a known creative ID from another tenant. The prior Dashboard, Design Studio, Video Studio, and shared asset APIs remain intact.
- Workspace-private user uploads for JPEG/PNG/WebP images, MP4/WebM clips, and common audio files now have signature checks, 100 MB limits, SHA-256 integrity verification, authenticated delivery, PostgreSQL metadata, and forced RLS. These are source assets, not generated media.
- The local FFmpeg engine assembles supplied images/clips with target sizing, titles, scene narration captions, cuts/fades, optional voice/music mixing, progress parsing, cancellation, staged output, and ffprobe validation. It is conventional assembly, not AI video/image/speech generation.
- A pinned project-local FFmpeg 9.0.2/ffprobe setup is installed under ignored `.tools/`; the app and worker now discover it without modifying system `PATH`. The setup checks archive paths and SHA-256 and verifies H.264/drawtext capabilities. The Gyan build has GPL-enabled components; review its licensing and codec obligations before distributing the binary.
- Actual-file evidence: an automated render produced a 10.000-second MP4 with H.264 720×1280 portrait video at 30 fps and AAC 44.1 kHz mono audio. A five-second source clip with an 880 Hz sound was followed by a still image and mixed with a 440 Hz recorded voice clip. Audio analysis detected both tones in the output and silence at the five-second scene boundary. FFmpeg decoded the complete file without errors. Extracted frames confirmed scene order and showed sans-serif titles, scene captions, and brand text. This synthetic acceptance fixture is not an AI output or customer workspace export.
- The opt-in durable worker claims jobs through a restricted PostgreSQL role, recovers expired leases from saved sources, reports progress, polls cancellation, stores private export metadata, and serves range-streamed preview/download files. PostgreSQL tests cover queue permissions and tenant isolation. `tests/video-worker-export.test.ts` now verifies a queued workspace project render into a private EXPORT MP4 (H.264 720×1280, ~10s), plus cancel/retry/failure recovery, when project-local FFmpeg is available.
- Not yet verified: workspace-uploaded clip audio, music mixing, image-logo overlay, Full HD output, other aspect ratios, 4K, 30-minute renders, export recovery, browser preview, or media-player walkthrough. No AI video, TTS, presenter, transcription, automated fact-check, or highlight-selection provider is configured.
- Content review/approval, version history, campaign planning, credit reservations and hard usage caps are still dependencies before broad metered-provider use.
- Creative Studio now has a server-side Sharp PNG renderer with crop, positioning, typography, brand-style, logo, and dimension controls. Design Studio exports fixed-layout PDF and editable OOXML DOCX/PPTX; generated files were parsed with PDF/Word/PowerPoint libraries. Workspace-scoped saved templates can be reused between Creative and document studios. Real AI generation is still unavailable without a configured local model. Browser verification and visual rendering in Office/LibreOffice remain outstanding; export parser checks do not replace those reviews.

### Provider investigation status (November 2026)

- FFmpeg is the local conventional media-assembly tool. The pinned development build is available locally; commercial redistribution requires reviewing its LGPL/GPL components and codec flags. No AI provider or model weights have been activated.
- Wan2.1 is a possible local AI-video adapter candidate, but needs PyTorch, large model downloads, compatible hardware, and model/data review. It is not installed or connected. See the [official repository](https://github.com/Wan-Video/Wan2.1).
- Kokoro-82M is a possible speech adapter for English experiments, not a complete Indian-language solution. The model card lists Apache 2.0, but runtime, language coverage, and voice terms still require review; it is not installed or connected. See the [model card](https://huggingface.co/hexgrad/Kokoro-82M).
- Any image-generation model and its workflow host must be evaluated independently for hardware and license terms before inclusion. No local image provider is installed. No paid provider is configured or called.

### Next development milestones

1. ~~Complete the local Video Studio journey…~~ **Done** (queued export + signed-in walkthrough).
2. ~~Expand actual-file HD/Full HD / progressive probes…~~ **Done**; routine 4K / 30-minute stay honesty-gated.
3. ~~Provider-independent editing + multi-reel + research claims…~~ **Done**.
4. ~~Video Studio commercial/provider-independent milestone (25 Nov 2026 evening):~~ durable `video_generation_jobs`, usage ledger reservations, split/merge/undo/multi-track read-model, brand-kit apply, SRT/VTT export, speech/ASR PATH probes, Runway/Wan2.1 discovery gated by `VIDEO_AI_PROVIDER_APPROVED` without live paid calls. **Done** for provider-independent plumbing; genuine AI media remains blocked.
5. **AI adapters are coded** (optional fal/Runway/Wan21, TTS/ASR/presenter/highlights). They are **not** mandatory product dependencies.
6. **Permanent ownership directive + platform roadmap incorporated** (`PERMANENT_PRODUCT_DIRECTIVE.md`, `docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md`, video detail in `docs/ADVANCED_VIDEO_AI_RESEARCH.md`).
7. **Multi-purpose Video Production Studio workstream (26 Nov 2026):** nine production categories + intelligent planner + multi-engine capability registry + hosting plan + i18n matrix + independent A40 evidence re-verify. Live in-app AI E2E and professional quality still **require additional authorization** (no GPU auto-rent).
8. **Video-only phase + A40 reference:** category-specific storyboard templates, capability matrix, gap inventory, no-cost owned-worker integration tests. **L40 removed as mandatory milestone.**
9. ~~**Media Library → prompt enhance → media-aware planner** (no-cost)~~ **Done in code + fixtures** (26 Nov 2026): production kit on existing assets, honest understanding, prompt versions, quality disclosure, UI journey wired. Live vision/LLM/generation still gated.
10. ~~**Video blocker resolution sprint** (no-cost)~~ **Register + no-spend fixes** (26 Nov 2026): `docs/VIDEO_BLOCKER_REGISTER.md`; media kit UX; structured (not fake-AI) prompt drafts + optional Ollama; scene status/duration fit; 4-layer quality disclosure. Live GPU/E2E still gated.
11. **Nine-category Production Engine (Stage 1 done 26 Nov 2026):** shared engine + workflow specs + routing/validation (`docs/VIDEO_NINE_CATEGORY_IMPLEMENTATION_PLAN.md`). **Next:** Stage 2 wire into service/UI panels + reference packs; Stages 5+ GPU only within remaining $25 auth — no auto-rent.
12. **Eight-category professional completion (audit 26 Nov 2026):** Animation **DEFERRED**. Roadmap package under `docs/VIDEO_EIGHT_CATEGORY_*` + editor/AI/QA/readiness plans. **First build stage:** category-to-app integration (no spend). Full pro AI/NLE requires funding beyond $25 pilot auth.
7. **Actual Video creation first:** Conventional T2V/I2V/V2V/Clip/Enhancement paths ship as **fallbacks**, tracked under A–G. Generative limitations stay **open requirements**. Continue browser create→edit→export workflows locally.
8. **Owned remote inference (pilot proved 26 Nov 2026):** Wan 2.2 TI2V-5B genuine T2V+I2V on Secure **A40** (L40 stock none) under ≤$8; spend ≈$0.34; Pod terminated. Next: wire owned worker into Video Studio jobs; prefer L40 when stock returns. A5000 remains blocked. Hosted Wan / RunPod public gen endpoints are not substitutes.
9. **Mode done only when A–G verified** — UI/FFmpeg alone never marks a mode fully complete; keep separate conventional vs AI evidence.
10. **Defer GCP production infrastructure** until Video Studio is complete; keep worker image portable from RunPod → GCP. No cloud resources created yet.

#### Creative / export / template implementation evidence (November 2026)

- Implemented server-rendered PNG exports at supported target dimensions, with crop zoom/pan, text alignment/scale, font selection, spacing, color, and logo controls. Output is saved to the shared asset library with usage tracking.
- Implemented workspace-scoped reusable templates and brand styles for Creative and Design/Brochure/Presentation workflows. RLS, cross-tenant denial, and template asset-reference deletion behavior are covered by PostgreSQL tests.
- Implemented fixed-layout PDF, editable DOCX paragraphs/images, and editable PPTX text boxes/shapes/images. Actual files were opened by `pypdf`, `python-docx`, and `python-pptx`; the unit suite also verifies package contents and dimensions. Visual rendering in Office/LibreOffice is still pending, and the PDF generator does not currently support embedded fonts or complex-script shaping.
- Verification on this increment: lint, TypeScript, 24 unit tests, PostgreSQL 18.6 tenant/RLS suite, and production build passed; one optional FFmpeg integration test is skipped because FFmpeg/ffprobe are unavailable.
- Environment limitation: the workspace can bind a loopback socket, but the process receives `EACCES` when connecting to its own listener. Process/CIM inspection is denied, so whether a dev server owns port 3000 is unknown. This is documented as an execution-environment access restriction, not attributed to the app or firewall. Browser verification was deferred as requested.
- Local AI availability: no ComfyUI/model was found, GPU inventory is not available to this process, and no model weights or paid/cloud services were installed or activated.
- Layout variations now use a single workspace-authorized transactional endpoint. PostgreSQL tests verify all three editable layouts are created together and reject cross-tenant variation requests. They remain explicitly separate from AI-generated image variations.

#### Shared Asset Library Phase 2 status

Implemented in code: bounded OOXML ZIP screening without extraction, private download-only office file handling, transactional version rows and history, a database-enforced single-current-version rule, tenant-scoped usage CRUD, reference-aware deletion, and workspace-only hash uniqueness with conflict recovery. PostgreSQL integration coverage currently verifies concurrent duplicate upload, concurrent replacement, usage idempotency, delete conflict, and cross-workspace denial. Still open before calling this phase stable: automated storage/DB failure injection, broader adversarial archive corpus, PDF parser-grade validation, malware scanning policy, safe archival/retention lifecycle, and operational orphan-file reconciliation. The tests and validator do not claim an antivirus guarantee.

Latest evidence (November 2026): lint and TypeScript checks pass; unit suite reports 15 passed and one FFmpeg test skipped due to missing local binaries; PostgreSQL tenant tests pass against a temporary PostgreSQL 18 instance, including concurrent duplicate upload/replacement, usage references, referenced-delete conflict, archive/restore, and cross-workspace denial; production build passes using a separate temporary Next output directory. These checks do not cover injected filesystem/database failures, a durable operation journal/orphan reconciler, full archive fuzzing, or parser-grade PDF validation. Keep Phase 2 open until those gaps have coverage.

The extended multi-modal requirements are maintained in [MULTIMODAL_CREATION_REQUIREMENTS.md](./MULTIMODAL_CREATION_REQUIREMENTS.md). Next, generalize the video-specific asset store into a shared workspace asset foundation with metadata, reuse, source relationships, and secure lifecycle. Then complete text/clip video and professional brochure/presentation exports, followed by capability-gated transformation adapters. Each creation mode remains a separate end-to-end milestone with actual file verification.

## Cross-cutting safeguards

These safeguards apply as the platform grows. Phase 1 implements the identity and tenant-isolation foundation; later phases add the AI, publishing, and data-lifecycle controls before those capabilities are exposed to customers.

## Product quality and development ownership

- Treat the master product instruction as the continuing product scope: a universal creative production suite, not an ordinary admin dashboard. Premium visual design and professional quality of exported content are product requirements. Build those workflows incrementally and verify actual outputs; do not label placeholders as production features.
- Continue through this roadmap autonomously in small reviewable increments. Routine component, database, testing, and documentation decisions do not need separate approval. Explicit approval is still required for paid/chargeable services, model-weight downloads, GPU provisioning, GCP spend, production credentials, legal/licensing commitments, real-money billing, and irreversible destructive data changes.
- Long videos use resumable scene-based jobs. Distinguish source-generation capability from render/export resolution and upscaling. Voice, language, duration, and format choices must come from verified provider capabilities.
- Design and document features should target real editable layouts and verified exports (PDF, DOCX, PPTX, PNG, JPG as appropriate). Never call a flattened image an editable document.
- Add each external provider or social network only after its actual capabilities, cost, data handling, API policy, permissions, rate limits, and failure behavior are understood. A missing provider must show a useful not-configured state.

### Authentication choice (decision still open)

Use **Better Auth as the initial candidate to evaluate**, with **Google Identity Platform as the managed alternative**. This is a recommendation for a time-boxed technical comparison, not approval to buy or adopt either service.

- Better Auth is an open-source TypeScript library and can store users, sessions, and authentication accounts in the same PostgreSQL database through Prisma. It avoids a per-user authentication license, but the team remains responsible for operating email verification and password-reset delivery, rate limits, abuse controls, security updates, session recovery, monitoring, and production support. Review its [Next.js and Prisma integration](https://www.prisma.io/docs/guides/authentication/better-auth/nextjs), [email/password behavior](https://better-auth.com/docs/authentication/email-password), and [security guidance](https://better-auth.com/docs/reference/security) against the project's current Node.js version and deployment setup before selection.
- Google Identity Platform is a managed option that can reduce the amount of password and identity infrastructure the team operates. Its current pricing includes a free monthly active user allowance for common email/social sign-in methods, with charges above the allowance; phone and some multi-factor messages can incur separate charges. Pricing and quotas can change, so check the [official pricing page](https://cloud.google.com/identity-platform/pricing) before any decision. It also creates provider-specific configuration and migration considerations.
- Before selecting either option, run a short comparison using registration, email verification, password reset, login, logout/session revocation, rate limiting behind Cloud Run, Prisma/PostgreSQL integration, tenant membership checks, recovery, support burden, and projected costs. Check compatibility with the repository's actual Node.js and Prisma versions; upstream integration guides and adapters can lag major version changes. Confirm the email delivery approach and budget cap separately. Do not put a secret or provider credential in browser code.
- Whichever option is selected, keep the app's organization, workspace, and membership records in the platform database. Authentication establishes who the user is; the app's authorization layer decides which tenant data that user may access. This keeps tenant rules and future identity-provider changes under platform control.

### Tenant isolation: application checks plus PostgreSQL RLS

Use multiple barriers together; neither a login check nor PostgreSQL Row-Level Security (RLS) alone is sufficient.

1. Each tenant-owned database row carries an `organization_id`; workspace-specific rows also carry `workspace_id`. Composite foreign keys and unique constraints prevent records from referencing a different tenant's parent record.
2. A shared server helper authenticates the request, looks up the user's active membership, and derives the authorized organization/workspace. Never trust a tenant ID supplied by a browser as proof of access.
3. Tenant reads and writes go through a Prisma tenant-scoped transaction wrapper. Inside the transaction, set the authorized tenant with a transaction-local PostgreSQL setting (`SET LOCAL` or equivalent `set_config(..., true)`). PostgreSQL RLS policies check that setting for select, insert, update, and delete. Missing tenant context denies access. Do not use a session-level setting that can survive a pooled connection being reused.
4. The normal application database role must not be a superuser and must not have `BYPASSRLS`. Use a separate, tightly controlled migration identity for schema changes. Review table ownership and `FORCE ROW LEVEL SECURITY` where appropriate so the app role cannot bypass its policies.
5. Keep Prisma/Cloud SQL connection pools bounded and aligned with Cloud Run maximum instances and request concurrency. A tenant transaction uses one checked-out connection for its lifetime; transaction-local settings are cleared automatically when it ends. Load-test pool limits before raising Cloud Run concurrency.
6. Test against real PostgreSQL (not only SQLite or mocked repositories): create tenants A and B, then try to read, list, update, delete, and attach each other's records through APIs and direct repository paths. Verify that missing context is denied and that a pooled connection serving A next cannot retain A's context when it serves B. Include worker jobs and optional callbacks in the same checks.

### AI credits, usage limits, and provider-cost controls

Before enabling any metered AI provider, add workspace entitlements and server-side usage accounting. Credits are a product limit, not a claim that provider billing is exactly equal to a credit.

- Store each workspace's included credit allowance and hard usage limits. Keep an organization-level spending ceiling too, so multiple workspaces cannot exceed the customer's agreed cap. Early MVP credits can be a fixed included allowance; do not enable credit purchases or surprise overages before billing is approved.
- Use an append-only usage ledger with a reservation/settlement lifecycle. Before a provider call, the server estimates and reserves its maximum allowed usage in a database transaction. If the workspace or organization cap would be exceeded, reject the request before calling the provider. Afterward, record the provider/model, feature, request ID, input/output units, estimated and reported cost, currency, status, and timestamp; settle actual usage or release the reservation after a failed/cancelled request.
- Use idempotency keys for generation requests and ledger writes so retries do not charge twice. Enforce caps atomically in PostgreSQL to prevent simultaneous requests from overspending. Set provider-side project quotas/budgets when available, plus application hard caps, alerts at configurable thresholds, and an emergency kill switch per provider.
- Do not log prompts or customer content merely to track costs. Keep operational logs to identifiers and usage metadata unless content logging is explicitly justified and disclosed. Reconcile provider usage records against invoices; report estimates as estimates until invoice reconciliation is complete.
- Establish a no-cost development mode and per-environment spend ceilings. A provider is not activated until its price model, data handling, limits, and expected worst-case cost are reviewed.

### Publishing reliability and duplicate prevention

Publishing is an at-least-once background workflow: a queue may deliver a task more than once, so database state and each handler must make repeated delivery safe.

- Create a durable publish job and an outbox event in the same database transaction as the schedule/publish request. Give each intended publish a unique idempotency key based on its request, connected account, content version, and destination. Enforce uniqueness in PostgreSQL. A worker claims a job atomically and records every state transition.
- Keep explicit states such as scheduled, queued, running, retry-wait, succeeded, failed, canceled, re-authentication-required, and outcome-unknown. Store platform post IDs and request IDs when available; keep an audit trail for user-visible failures and operator recovery.
- Retry only transient network failures, rate limits, and temporary server errors, with bounded exponential backoff and jitter, honoring the platform's retry-after guidance. Do not blindly retry invalid content, permission failures, or token failures. Cap attempts and send exhausted jobs to a reviewable dead-letter/recovery state.
- Encrypt refresh/access tokens at rest and keep them server-side. On expiration, refresh once through the platform adapter. If refresh fails or consent is revoked, stop automatic attempts, mark the account as requiring re-authentication, alert an authorized workspace member, and pause affected schedules. Reconnection must not create a second publish job.
- Some platform APIs do not provide an idempotency guarantee. If a request times out after the platform may have accepted it, mark the result outcome-unknown and reconcile with the platform before retrying. Never assume a timeout means nothing was published. Provide a safe operator/user recovery action and record its audit event.
- Test duplicate queue delivery, worker crashes, rate limits, expired/revoked tokens, uncertain timeouts, manual retry, and recovery of stuck jobs against adapter fakes and, before claiming support, an eligible official platform test account.

### Customer data, deletion, retention, and recovery

- Distinguish removing a member account from deleting an organization/workspace. Require recent authentication and the appropriate owner/admin role for destructive actions; provide an export path and clear confirmation. Revoke the member's sessions immediately. For tenant deletion, stop jobs and revoke/delete connected credentials promptly, then mark tenant data for scheduled purge.
- Define retention periods by data type before commercial launch (content/assets, usage ledger, security/audit records, OAuth credentials, and backups may have different legal and operational needs). Do not retain content indefinitely by default. Apply the approved retention policy to database rows, object storage, logs, and third-party integrations; record the deletion request and completion status.
- Use encrypted Cloud SQL backups and point-in-time recovery (PITR). A restore creates a separate recovery instance first; validate it, then cut over under a documented runbook. Set recovery point and recovery time objectives (RPO/RTO) before production rather than promising untested recovery. See [Cloud SQL point-in-time recovery](https://cloud.google.com/sql/docs/postgres/backup-recovery/pitr).
- Restoring a backup can bring back data deleted after that backup was made. Keep deletion tombstones in a durable recovery record independent of the restored database, and reapply them to database rows, stored assets, and connector credentials after any restore. Backups must expire according to the approved retention schedule; tell customers when deletion from rotating backups will be complete.
- Test both point-in-time restoration and the deletion-tombstone replay process before production and after material recovery changes. Record the restore date, data point, validation results, and any data loss window. Restrict restore access and audit it.

## Proposed MVP: a usable universal content marketing product

The MVP must be useful to customers from any industry without an industry pack. It must let a customer manage their team and brand, create real content and campaign assets, plan and review them, and complete a real publishing workflow. It is not complete when it is only a dashboard, a project form, or a renamed Real Estate prototype.

### MVP scope

- **Secure SaaS workspace:** sign-in, organizations, workspaces, owner/admin/member roles, server-side authorization, and tenant isolation backed by PostgreSQL and Prisma. No customer data should live only in browser `localStorage`.
- **Universal onboarding:** allow selection of any available pack, General Business, or Custom Industry. Customers can finish onboarding and use the core with no pack selected.
- **Team and brand management:** save workspace members and reusable brand profiles, including voice, audience, goals, and visual identity. These fields are general business concepts.
- **Pack-free content creation:** produce and save social posts, captions, campaign copy, and blog/article drafts, with channel variations, language settings, hashtags, and calls to action. This core workflow must work with no pack installed.
- **Pack-free campaign and calendar workflow:** create campaigns, organize content, review and approve drafts, and save planned dates with clear draft, review, approved, and scheduled states.
- **Usable design creation:** create branded graphics and carousel assets using templates, plus one real AI image-generation path if an approved provider and cost limit are in place. Template output must not be presented as AI-generated output.
- **Pack-free publishing workflow:** schedule and publish approved content through at least one verified official social platform adapter, selected after API and account eligibility review. Provide a clearly labeled manual export/publishing path for unsupported destinations; do not count a mock connection as publishing.
- **Basic reporting and usage controls:** show real content/workflow status and AI usage. Show social performance only when it is actually returned by the connected platform and identify its source.
- **One complete industry pack as an architecture proof:** implement it only after the universal content, brand, campaign, calendar, and publishing workflows work without a pack. Real Estate may be selected as the example, but it is optional and must not shape the core.
- **Cost and reliability controls:** provider adapters, explicit usage limits, and clear loading, empty, success, and error feedback. Enable paid AI providers only after costs and data policies are reviewed and approved.

### MVP acceptance gate

Call the MVP ready only when all of these are demonstrated end to end:

1. A General Business customer and a Custom Industry customer can onboard without an industry pack.
2. Both can manage a brand, create and save content, run a campaign, use the calendar/review states, and reach the publishing workflow using the same shared core.
3. At least one eligible social account can complete an actual approved publish flow through a verified official API. Other platforms can remain manual or unconnected, with that limitation clearly shown.
4. The example industry pack can tailor the shared experience without changing core models or making any core workflow depend on that pack.
5. Automated checks verify the core works with no pack, with a pack enabled, and after that pack is disabled; tenant access checks verify that one customer cannot read or change another customer's data.
6. Primary user journeys have end-to-end verification where practical. Users can see when generation, saving, scheduling, or publishing succeeds or fails. No placeholder metrics or fake integrations are shown as real.

An unavailable official API or unapproved AI provider is a real MVP dependency to resolve, not a reason to claim that a mock integration or template is the working feature.

### Deliberately after the MVP

- Full AI video rendering, AI voice, subtitles, long-form video workflows, and high-resolution/4K tiers. These require background rendering jobs, asset storage, quality checks, and a reviewed cost model.
- Additional image providers and advanced design variations beyond the initial usable design workflow.
- Automatic publishing to every listed social network. Add each additional platform after its official APIs, permissions, OAuth requirements, and account restrictions are verified.
- CRM, lead-generation, marketing, and business-system connectors. The existing Real Estate platform is one optional connector, not an MVP prerequisite.
- Advanced cross-platform analytics and recommendations beyond the verified data available from MVP workflows.
- Payment checkout, complex subscription billing, white-labeling, and public APIs. Plan for them in the SaaS foundation; implement them when launch scope and operating costs are understood.
- Additional complete industry packs. The initial pack contract must be independent and tested before expansion.

## Development sequence, dependencies, and milestones

| Phase | Work | Depends on | Milestone |
| --- | --- | --- | --- |
| 0. Product and architecture contracts | Agree on MVP workflows, generic terms, core entities, industry-pack extension points, connector boundaries, and publish-capable MVP requirements. Record the current dashboard assumptions and preserve its project workflow. | Current dashboard and this vision | The design explains a pack-free customer journey and does not make an industry or external connector mandatory. |
| 1. Secure account, workspace, and onboarding vertical slice | Compare authentication candidates, then implement verified registration, login, logout, password recovery, organization/default-workspace creation, owner membership, and onboarding for any pack, General Business, or Custom Industry. Add PostgreSQL/Prisma migrations, RLS policies, tenant-scoped transactions, server-side authorization, and cross-tenant tests together. Preserve the current dashboard at its existing route while adding the new flow alongside it. | Phase 0; Node.js/runtime and email-delivery choice; PostgreSQL development/test environment | A new verified customer creates an organization and workspace, signs in, completes onboarding without a pack, and sees only its tenant data. Automated PostgreSQL tests prove tenant A cannot access tenant B. Existing dashboard behavior still works. |
| 1b. Workspace-scoped project foundation | Add tenant-owned project configuration records and secured create/list/delete APIs. Add an explicit workspace-open action and connect the existing form/list UI to PostgreSQL when a workspace is selected, while preserving localStorage behavior for the no-workspace dashboard. Make project industry entry open-ended and remove the Real Estate default. | Phase 1; existing dashboard components and RLS transaction helper | A member can open an authorized workspace and manage project configurations there; another organization's IDs return no data. The legacy root flow remains available. Projects are clearly described as saved settings, not generated content. |
| 1d. Non-destructive legacy project import | Copy valid localStorage projects to the explicitly selected workspace in bounded batches. Key imports by the old local ID, skip duplicates, report invalid rows, retain local originals, and make interrupted retries safe. | Phase 1b; stable local project IDs; tenant-scoped project API | Repeated imports do not duplicate or overwrite workspace projects, invalid rows do not block valid ones, and an interrupted import can be safely retried without losing browser data. |
| 1c. Workspace brand profile foundation | Let owners/admins create and maintain business identity, description, audience, and voice; let workspace members read it. Persist it with tenant-scoped APIs and RLS. | Phase 1; workspace project foundation | A workspace can manage multiple universal brand profiles with role-aware access and useful empty/loading/error/success states. |
| 2a. Manual content draft foundation | Let workspace members author, save, edit, list, and delete content drafts across open-ended formats and languages. Keep drafts tenant-scoped. Clearly label manual drafting while no AI provider is configured. | Phase 1; workspace context | A member can manage real drafts with PostgreSQL persistence and cross-tenant tests. No provider call or simulated AI output is used. |
| 2. Universal brand and content engine | Build brand management and content creation screens with saved backend records, authorization, provider-neutral text generation, prompt/version handling, social and blog drafts, channel variations, language, hashtags, calls to action, usage metering, and clear errors. Ensure campaigns can collect content from any industry. | Phase 1; selected provider, approved data policy, and spending limits | A pack-free customer can create, save, edit, and review useful brand-specific content and campaign drafts end to end. |
| 3. Universal campaign, calendar, and review workflow | Build campaign, calendar, and review screens with saved workflow states, team permissions, approvals, and planned dates. Keep scheduled state distinct from published state. | Phases 1 and 2 | A team can plan a campaign, review and approve saved content, and see its intended schedule without an industry pack. |
| 4. Usable design and carousel creation | Build design screens with reusable brand styles, templates, graphics, carousel layouts, asset storage, and export. Add one real image-generation provider only after quality, rights, labeling, data policy, and cost are approved. | Phase 1 brand/storage foundation; Phase 2 content; approved asset/provider choices | Pack-free customers can create and use branded visual assets; generated output is clearly distinguished from template output. |
| 5. Pack-free social publishing vertical slice | Build account connection and publishing UI with secure server-side credentials, approvals, schedule/publish operations, one verified official platform adapter, status, errors, and safe retries. Provide an honest manual path for other destinations. | Phases 1–3; platform API access, account eligibility, and security review | An approved item is actually published to an eligible connected account, and the workflow works with no industry pack. |
| 6. Industry-pack contract and independence test | Define a versioned pack contract. Implement one complete example only after the pack-free core works. Real Estate may be chosen after approval, but stays optional. Test every extension against core flows and a contrasting industry's requirements. | Phases 1–5 universal core | General Business and Custom Industry flows work with no pack; enabling or disabling the example pack does not alter or break shared workflows. No industry-specific assumptions leak into core models, prompts, screens, or business logic. This phase closes the MVP gate. |
| 7. AI Video Studio and background jobs | Build video creation and job-status UI with server-side jobs, queueing, progress, retries, storage, voice, subtitles, languages, aspect ratios, and supported quality tiers. Introduce Cloud Tasks/Cloud Run workers when deployment and costs are approved. | Phase 1; approved video/voice providers and budget; design/asset workflow as needed | A video job completes or reports a recoverable error without blocking normal workspace use; quality claims match verified output. |
| 8. More social platforms and analytics | Add more official platform adapters individually. Extend reporting only with verified content, campaign, and social data, with source and coverage shown. | Phase 5; each platform's API approval and data access | Each supported platform works end to end, and reports show only data the customer is authorized to see. |
| 9. Optional business connectors | Add a shared connector contract and customer-controlled connection UI. Implement each CRM, lead, marketing, or business platform as a separate adapter with field mapping, authorization, retry, and disconnect behavior. | Phase 1 security; connector contract; each external platform's API/webhook agreement | A customer can connect or skip each supported system; the platform remains usable when all connectors are absent. |
| 10. Commercial launch and expansion | Add subscription/payment flows, credit settlement, monitoring, privacy/retention workflows, security review, recovery, and production readiness. Expand industry packs, connectors, white-label options, and public APIs as measured follow-up work. | MVP gate complete; measured usage and operating costs | A commercial release is supportable and secure without depending on any single industry or connector. |

## Phase 1: detailed implementation plan

This is the proposed first implementation phase. It is a complete, deliberately narrow vertical slice for secure customer registration, login, workspace setup, onboarding, and tenant separation. It does not attempt to implement AI generation, social publishing, billing, or team invitations yet.

### 1. Decisions and preparation

- Compare Better Auth with Google Identity Platform using the checklist above. Better Auth is the initial low-license-cost candidate; Google Identity Platform is the managed alternative. Choose only after verifying current runtime compatibility, account recovery, email verification, proxy rate limiting, operating effort, migration path, and current prices. No paid identity provider is selected by this plan.
- Decide how verification and password-reset email is delivered and set a small development/test budget limit. In local development, use a safe email capture/test method rather than sending real customer mail.
- Establish local and CI PostgreSQL databases. RLS tests must run on PostgreSQL because SQLite cannot verify PostgreSQL policies.
- Record the existing dashboard route and its current behaviors as preservation checks before adding authentication.

### 2. Database and backend

- Add versioned Prisma migrations for users/authentication records (per the selected solution), organizations, workspaces, memberships, and onboarding preferences. The onboarding preference supports any catalog entry, General Business, or a customer-supplied Custom Industry value; an industry pack can be absent.
- When a verified user submits organization and onboarding details, create the organization, its default workspace, owner membership, and onboarding choice in one transaction. A failure must roll back all of them, so there are no half-created tenants.
- Add shared server helpers for session validation, membership/role checks, tenant-scoped Prisma transactions, and safe error responses. Tenant IDs in request bodies or URLs are only resource selectors; membership and RLS decide access.
- Enable RLS for tenant-owned tables with deny-by-default policies. Use a non-bypass application role, distinct migration credentials, and transaction-local tenant context. Keep database secrets server-side.
- Add rate limits and safe account enumeration behavior to account endpoints; do not reveal whether an email exists in password-reset responses. Protect cookies and origins using the selected auth library's supported settings and Cloud Run proxy configuration.

### 3. Frontend and user journey

- Add registration, email-verification status, login, password-reset request/completion, onboarding, and a protected first-workspace screen. Provide accessible loading, validation, success, and recoverable error states.
- Onboarding allows General Business, Custom Industry (with a customer-entered label), or any industry pack currently available. It can be completed with no pack selected and no connector attached.
- Keep the current dashboard at its existing URL and behavior during this phase. Add the new account flow alongside it; do not make the root dashboard redirect or replace it until the new flow and preservation checks pass and a later integration step is approved.
- After successful onboarding, the new user sees a minimal real workspace identity and membership from PostgreSQL, not mock dashboard data. Do not imply that AI, analytics, or publishing is active yet.

### 4. Roles and access in this phase

- Create only the roles needed for safe workspace ownership: Owner, Admin, and Member. The registering customer becomes Owner; no invitation flow is required in this phase.
- Require an active membership for every workspace route/API. Owner-only operations in this phase are limited to organization/workspace settings needed for onboarding. Define and test explicit deny behavior for unauthenticated users, removed memberships, and mismatched tenant IDs.
- Treat one user belonging to more than one organization as a supported data shape even if workspace switching UI is deferred. The server always uses the explicitly selected, membership-checked organization context.

### 5. Tests and acceptance criteria

- Unit tests: input validation, onboarding choices, membership/role decisions, and transaction rollback behavior.
- Integration tests on PostgreSQL: migrations and RLS policies; registration transaction; missing tenant context denial; and pooled-connection context cleanup.
- Cross-tenant tests: create tenants A and B and prove A cannot list, read, change, delete, or attach B's organization/workspace records by guessing IDs. Repeat through UI APIs and direct tenant-scoped repository functions. Verify background callbacks cannot bypass the same boundary.
- End-to-end tests: register a customer using test email capture, verify the account, log in, complete General Business onboarding with no pack, log out, log back in, and reach the protected workspace. Repeat onboarding with Custom Industry. Verify invalid credentials, unverified account, expired session, and recoverable server failure show useful states.
- Preservation checks: the existing dashboard still loads and its existing project create/list/delete interactions continue to work as before. Keep this route available until the new workspace flow has passed all acceptance checks; only then propose a separately approved dashboard integration step.
- Phase 1 passes only when lint, type checking, production build, unit/integration/e2e checks, and the PostgreSQL cross-tenant suite pass. If any test uses a fake identity or fake persistence, label that test as a limited prototype test and do not count it as proof of secure registration or tenant isolation.

### 6. Not in Phase 1

No AI provider calls or credits ledger, social OAuth/publishing, CRM/lead-generation connectors, subscription billing, team invitations, or dashboard replacement. Their data contracts are planned above, but they enter implementation only in their own later full-stack vertical slices.

### Phase 1 and current project milestone status (November 2026)

- The local full-stack foundation is implemented with Better Auth, Prisma/PostgreSQL, organizations, multiple workspaces, owner/admin/member roles, General Business and Custom Industry preferences, and authenticated organization management APIs.
- PostgreSQL RLS is enabled for organization, workspace, membership, industry-preference, project, and brand data. The app uses transaction-local user/organization context; tests connect as a non-superuser role with `BYPASSRLS` disabled.
- Automated tests start a temporary real PostgreSQL server and exercise registration, email verification, sign-in, organization onboarding, multiple organizations, cross-tenant read/write denial, role checks, industry preference updates, and connection-pool context cleanup.
- Better Auth is the self-hosted no-license-fee candidate used by this local implementation. No paid identity or email service is activated. Local verification/reset links are printed by the development-only console sender; configure and review a production email provider before customer-facing deployment.
- The dashboard remains at `/`. Its no-workspace flow retains browser-local project create/list/delete behavior; a signed-in user can select a workspace and use PostgreSQL-backed, membership-checked project create/list/delete. The project API enforces organization membership and the projects table has forced RLS. Legacy localStorage records have not yet been imported to a workspace.
- Owners and admins can create, edit, list, and delete workspace brand profiles containing a name, description, audience, and voice. Members can view profiles but cannot change them. The brands table has forced RLS and role checks in both its service and database policies.
- Workspace members can author, save, edit, list, and delete manual content drafts in open-ended formats and languages. Drafts are persisted with tenant-scoped APIs and RLS; the UI says AI is not connected.
- The workspace project form defaults to General Business and accepts open-ended industry names. Brand profiles and manual drafts work without an AI provider or industry pack. AI generation, templates, professional design/document exports, video jobs, publishing, analytics, invitations, credits, subscriptions, billing, and production email remain unimplemented.
- Real PostgreSQL tests cover project, brand, and content draft CRUD, owner/admin restrictions, unauthenticated API denial, cross-tenant access denial, and missing tenant context. The suite has passed on the current schema.

## Baseline audit and remaining assumptions

The app is an early foundation, not yet a production SaaS. The original dashboard contained the following Real Estate assumptions; the project-form default, examples, and finite choice list have been removed in the workspace project flow:

- The sidebar still includes a `Lead Integration` placeholder. Rename/replace it with optional business connectors as that functional module is implemented.
- Root dashboard visits without an explicitly opened workspace still use browser-local storage; workspace-selected project flows use tenant persistence. A non-destructive import retains the browser originals, uses the legacy ID as an idempotency key, and reports invalid rows.
- Most studio, calendar, publishing, integration, and analytics sidebar entries are presentation placeholders; they must not be treated as completed product features.
- Workspace selection currently chooses which project's API scope is used, but active organization switching, workspace-scoped team membership, and invitations are not implemented.
- There is no industry-pack catalog/contract, no provider registry, no production email sender, no AI/video rendering integration, and no real analytics or social account integration.

These gaps stay visible in the roadmap. Continue implementing them in small full-stack stages and preserve existing create/list/delete behavior.

## Dependencies and guardrails

1. **Tenant security before customer data:** every server-side read and write must authorize the user's organization/workspace. Authentication alone is not tenant isolation.
2. **Core records before packs:** define general business, brand, campaign, content, workspace, and team concepts before industry extensions.
3. **No-pack path is mandatory:** onboarding and the universal content engine must operate with General Business or Custom Industry and zero industry packs installed.
4. **Pack independence is tested:** every pack must pass core workflow checks both enabled and disabled; a pack cannot become a hidden dependency of the shared product.
5. **One feature slice at a time:** build UI, APIs/business rules, data models/persistence, security, user feedback states, and tests together; never schedule a frontend-only phase followed by a backend phase.
6. **Provider costs before enablement:** agree on quality, data policy, and spending limits before activating calls that can incur fees.
7. **Platform approval before publishing claims:** verify official API permissions, account eligibility, and restrictions before calling an adapter supported.
8. **Connectors remain optional:** agree on each external platform's API/webhook contract and owner; never make one CRM or lead system a core dependency.
9. **Analytics follow real data:** do not invent metrics or imply complete platform coverage when data is partial.
10. **Completion requires verification:** test business rules, API/data behavior, tenant boundaries, and end-to-end journeys where practical; verify meaningful success and error paths.

## How to use this roadmap

- Work on one phase or small milestone at a time.
- Before a substantial implementation stage, explain the scope, data changes, outside services, and possible costs in beginner-friendly language. Do not stop for routine approvals; pause only at the explicit approval gates above.
- Preserve and progressively connect the current dashboard rather than discarding its working project workflow.
- Mark a milestone complete only after it works end to end and security, industry independence, and error paths have been checked.
- Update this roadmap when customer research, provider choices, platform APIs, connector contracts, or MVP scope changes.

## Storage operation journal milestone

Implemented groundwork: additive migration `202611200001_asset_storage_operations`, forced RLS, workspace-scoped idempotency, operation kinds and states, lease claims/expired-lease recovery, retry scheduling/attempt limits, state-transition validation, and owner/admin-safe operation listing. PostgreSQL-backed coverage verifies migration/RLS, cross-tenant denial, duplicate idempotency, concurrent distinct claims, lease recovery, safe summaries, retry metadata, and attempt exhaustion.

**Lifecycle connection implemented:** upload, replacement, archive, restore, and permanent deletion now use the journal. Upload and replacement retain prior usable versions until transaction commit; archive/restore state and journal completion commit together; deletion records its tombstone before removing the asset row and file, and blocks active references. Owner/admin local-storage reconciliation supports dry-run, a minimum 24-hour grace period, durable per-item cleanup records, immediate reference checks, stale staging cleanup, and retry after an interruption between unlink and journal completion.

`npm test` passed against temporary PostgreSQL 18 (15 unit tests passed, 1 optional FFmpeg integration skipped because local FFmpeg tools are absent); `npm run lint`, `npx tsc --noEmit`, and the production build passed. The build used isolated output `.next-storage-verify`, then restored Next-generated type references and removed only that isolated output. The hardening claim remains bounded to the tested local-filesystem and simulated expired-lease scenarios: tests do not forcibly kill the process or prove machine/power-loss durability. Cleanup is manually triggered through the workspace API, and unjournaled legacy files with no provable workspace owner are left in place. See [the development report](./DEVELOPMENT_REPORT.md) for operation ordering, test scope, and limitations.

## Video Studio: saved project history increment

Video project saves now keep immutable, workspace-scoped brief/script/storyboard/settings snapshots. Members can list and restore versions; a restore is validated and recorded as a new version. Snapshot asset references block accidental deletion of media needed by history, and deleting a video project clears its own history references while preserving media used elsewhere. The PostgreSQL 18.6 tenant suite verifies concurrent save numbering, restores, cross-organization denial, retained asset protection, and reference cleanup. Projects that predate this migration start history at their next successful save; previous states are not reconstructed. This increment does not complete video production: the nine requested modes remain tracked, no AI-video or speech provider is configured, FFmpeg/ffprobe are unavailable in this environment, and no actual MP4 was produced. See [the development report](./DEVELOPMENT_REPORT.md) for exact test evidence.
