# Universal AI Studio: Product Vision

## Product

**Universal AI Studio** is a commercial, multi-tenant SaaS platform for AI-assisted content creation and social media marketing. From its first product release, the shared platform must serve businesses, agencies, creators, and organizations across industries. No single industry defines the platform's identity, core data model, or default workflow.

The platform should help customers manage their teams and brands, plan, create, review, schedule, publish, and learn from content in one workspace. Customers choose their industry during onboarding; industry-specific terminology, workflows, templates, rules, and compliance guidance are optional extensions supplied by independent, configurable packs. The list of industries is open-ended.

## Permanent technology ownership

Universal AI Studio must become an **independent, comprehensive AI technology and production platform**. This is a permanent product requirement. See [PERMANENT_PRODUCT_DIRECTIVE.md](./PERMANENT_PRODUCT_DIRECTIVE.md), [docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md](./docs/INDEPENDENT_AI_PLATFORM_ROADMAP.md), and [docs/CLOUD_GPU_INFERENCE_ARCHITECTURE.md](./docs/CLOUD_GPU_INFERENCE_ARCHITECTURE.md).

- Own orchestration, workflows/agents, generation and processing pipelines, model registry/routing, GPU worker communication, evaluation, and marketing intelligence over time.
- Open-weight models are starting technology, not permanent product identity. Progressively fine-tune and train proprietary models where feasible.
- Customers use a **professional browser interface only** — no local GPUs, Python, or model installs. AI inference runs on **our remote infrastructure**.
- External paid AI providers are **optional adapters**, never mandatory dependencies. Any backend must be replaceable without redesigning the product.
- Initial GPU development direction: **RunPod Secure Cloud**. **A40 Wan pilot is the preserved reference**; **L40 is not a required milestone**; A5000 blocked on host RAM. Planned production: **GCP**. Provider ops stay behind portable adapters.
- First owned video experiment target: **Wan 2.2 TI2V-5B** for Text-to-Video and Image-to-Video on our weights — not hosted Wan APIs. Wan is one engine inside a multi-engine production system.
- **Video Studio** is a complete multi-purpose AI Video Production Studio (cinematic, animation, podcasts, presenters, demos, ads, documentary/education, social/creator, custom) — not merely Text-to-Video.
- No provider activation, weight downloads, GPU rental, or cloud spending without explicit authorization. Proposed experiment budgets are not permission to spend.
- Never claim AI functionality that is only simulated or conventional media processing. Track modes with A–G completion dimensions; keep successful execution, valid MP4, visual acceptability, and professional quality as separate levels.
- Do not shrink product scope to laptop limits; classify work as local-now, hardware-gated, training-gated, GCP-gated, or approval-gated.
- Complete **Video Studio** first; defer GCP production infrastructure until Video Studio is complete. Preserve all existing progress.

## Product principles

- Build one universal core for businesses, agencies, creators, and organizations across all industries from the beginning.
- Do not put any industry's assumptions into core data models, workflows, onboarding, user interfaces, prompts, or business logic.
- **Universal onboarding:** customers can choose any available industry, **General Business**, or **Custom Industry**. No industry pack is mandatory.
- **Universal content engine:** core content creation, brand management, campaigns, and publishing workflows must work without depending on an industry pack.
- **Industry independence testing:** test every new industry pack against the universal core to ensure it introduces no hard-coded assumptions or dependencies.
- Keep each customer's organization, workspace, users, content, integrations, and credentials isolated.
- Treat AI as an assistive tool. People must be able to review and approve content before it is published.
- Do not invent factual claims or present AI-generated visuals as real photographs.
- Use official social platform APIs and follow their permissions, policies, and restrictions.
- Keep provider integrations modular and optional. Do not expose API keys or put secrets in browser code.
- Be clear when a capability is a prototype, a manual workflow, conventional processing, or a working AI integration.
- Build in small stages, preserve working dashboard behavior, and avoid unnecessary paid services.
- Build each capability end to end, feature by feature. Deliver its frontend interactions together with backend APIs/business logic, database models and persistence, authentication and tenant authorization, loading/error/success states, and automated tests including end-to-end verification where practical. A frontend-only screen is not a completed feature.
- Use mock data only when necessary for early exploration, label it clearly, and do not count it as completed functionality.

## Professional creative production standard

The product must feel like a polished creative workspace as well as a dependable SaaS product. Good-looking navigation alone is not enough: generated files and media must also be useful, readable, correctly formatted, and clearly labeled when AI-generated or illustrative. Creation flows need accessible controls, live progress for real work, useful previews, and clear recovery when a job fails.

- Video work must be scene-based for longer durations, from short social clips through videos up to 30 minutes. Native generation quality, rendering resolution, and upscaling must be described separately; 4K is offered only when the actual provider and render pipeline support it.
- Video capabilities may include presenters, cinematic visuals, voiceovers, subtitles, multiple languages and aspect ratios. Provider capability records, including Indian languages and voice styles, determine what can be selected. Voice cloning requires consent.
- Design and document work may include graphics, carousels, brochures, flyers, advertisements, reports, proposals, and presentations. Editable source files must be distinguished from flattened exports. PDF, DOCX, PPTX, PNG and JPG are supported only when implemented and verified for the requested output.
- Templates, brand systems, and editing tools should enable distinct professional directions, consistent multi-page layouts, and reusable customer-owned work.
- Content creation, planning, approval, team collaboration, scheduling and publishing remain useful without an industry pack. Social-platform support is claimed only after official API, permissions, account eligibility, and actual success behavior are verified.
- Analytics must come from authorized, measurable sources. Estimated or unavailable metrics must be labeled; sample figures cannot be presented as customer performance.

## Core modules

### 1. AI Video Studio

- Operate as a **complete multi-purpose AI Video Production Studio** for businesses, agencies, creators, educators, and production teams — not merely Text-to-Video.
- Cover cinematic/film, animation/cartoons, podcasts/conversations, interviews/presenters, product/project demos, marketing/advertising, documentary/educational, social/creator, and custom productions inside one studio.
- Preserve all nine generation modes plus advanced scripting, storyboard, research, multi-scene, ASR/TTS, presenters, enhancement, highlights, and professional multitrack editing.
- Use an intelligent production planner so users describe goals in natural language, then edit brief/script/storyboard before expensive jobs.
- Route work through a multi-engine capability registry (Wan is one owned engine among replaceable adapters).
- Support AI voiceovers, subtitles, and multiple languages with honest locale verification.
- Produce platform-specific formats and aspect ratios.
- Target high-quality rendering, including 4K where the selected provider and workflow support it.
- Run rendering and generation as background work and show real progress, completion, and failures — never fake success.

### 2. AI Design Studio

- Create images, posters, banners, graphics, thumbnails, and social carousels.
- Support reusable templates, brand styles, and multiple design variations.
- Clearly identify generated or illustrative imagery when it could be mistaken for a real photograph.

### 3. AI Content Studio

- Create social captions and posts, blogs and articles, marketing copy, and campaign content.
- Produce platform-specific content variations, hashtags, and calls to action.
- Support multiple languages and brand voice settings.

### 4. Content Calendar

- Plan daily and monthly content, including campaigns.
- Suggest content based on a business's goals, with optional guidance from an industry pack.
- Track draft, review, approval, and scheduled states.

### 5. Social Media Publishing

- Support YouTube, Instagram, Facebook, LinkedIn, and Threads through platform-specific adapters.
- Connect the company's own social accounts and customer-authorized accounts.
- Support automatic publishing and approval-based publishing.
- Track publishing status, platform responses, and errors, with safe retry behavior.
- Use official APIs and respect platform permissions, policies, and limits.
- These are publishing destinations. They are separate from lead-generation sources and connectors.

### 6. Industry Manager

- Load independent, configurable industry packs with their own templates, workflows, terminology, content rules, and compliance requirements.
- Example packs include Real Estate, Healthcare, Education, Finance, Retail and E-commerce, Manufacturing, Hospitality, Travel, Automotive, Technology, Professional Services, Food and Restaurants, Fitness and Wellness, Media and Entertainment, and other industries in the future. This list is not a limit.
- Let customers select and configure their industry during onboarding. The universal core remains available regardless of pack selection.
- Keep industry-specific behavior in packs and extension points rather than spreading industry checks through shared application code.
- Never invent factual claims or misrepresent generated visuals as real photographs.

### 7. Optional Business Connectors

- Make CRM, lead-generation, marketing, and other business-system integrations optional connectors, not required parts of onboarding or the core workflow.
- Support separate adapters for the company's existing Real Estate lead-generation platform, other CRMs, marketing systems, and business platforms.
- Treat any lead/project data as an optional input to content workflows; treat social networks as separate publishing destinations.
- Keep each connector modular. Agree on API, webhook, data, ownership, and security contracts with the relevant platform team before implementing it.

### 8. Analytics

- Track content and campaign performance.
- Provide reports and dashboards.
- Use measured performance to improve future content recommendations.

### 9. Customer and Team Management

- Manage customer organizations, workspaces, team members, and access roles.
- Support businesses, agencies, creators, and organizations with shared core workflows.

### 10. Commercial SaaS foundation

- Support multiple customer organizations and workspaces with strict tenant isolation.
- Provide user accounts, roles, and permissions.
- Support subscription plans and usage credits.
- Store customer integrations and social credentials securely.
- Leave room for future white-label and API capabilities.

## Technology direction

- **Application:** Next.js 16, TypeScript, and Tailwind CSS.
- **Backend:** Node.js architecture built alongside each frontend capability so every delivered feature works end to end.
- **Database:** PostgreSQL and Prisma when persistent backend data is implemented.
- **Google Cloud:** Cloud Run, Cloud SQL, Cloud Storage, Cloud Tasks, and Secret Manager are the **planned production** building blocks. Implementation is deferred until Video Studio is complete; architecture stays portable from development GPU hosts.
- **GPU development (direction):** RunPod Secure Cloud adapters for approved experiments; portable owned inference worker image (`infra/gpu/wan22-ti2v-a5000`) for Wan 2.2 TI2V-5B.
- **AI (owned first):** Platform-owned orchestration, capability registry, pipelines, jobs, remote worker protocol, evaluation, and asset/element systems. Bootstrap with legally reviewable open-weight models; optional commercial adapters behind the same interfaces. Never as hard product dependencies.
- **Long-running work:** Background jobs for rendering, generation, and publishing, with visible status and recoverable errors in the browser.

## Development strategy

- Build carefully in small, reviewable stages and explain technical choices in beginner-friendly language.
- Develop frontend and backend together for each feature, connecting the interface to its real server-side behavior within the same stage.
- Preserve existing working functionality.
- Build the universal foundation first. Then implement one complete industry pack as a test of the architecture; Real Estate may be the first example, but it must not determine the core design.
- Test the complete universal content engine with no industry pack installed, including brand management, campaigns, and publishing workflows.
- Test each new pack against that pack-free core and verify that both can work independently; include different industry selections and General Business/Custom Industry configurations in the check.
- Design shared product capabilities so any future industry pack can be added without rebuilding the platform.
- Avoid building every module at once and avoid unnecessary paid services.
- Do not describe a UI mockup as a working AI, publishing, analytics, or integration feature.
- Make security, tenant isolation, reliability, and scalability part of the design from the beginning.

## Current project baseline (November 2026)

The project now has an account and workspace foundation alongside the original Next.js and TypeScript dashboard. It includes email/password registration with verification and password recovery, organizations, multiple workspaces, organization membership roles, editable workspace industry preferences, Prisma/PostgreSQL persistence, and PostgreSQL row-level security. Local verification and reset links use a development-only console sender; production email delivery has not been selected or configured. AI generation is provider-independent: a deterministic development-only sample adapter and an optional loopback-only Ollama adapter are available for Content Studio workflow development. No paid provider is configured or called. The Design/Template Studio has a searchable built-in template library, workspace brand associations, duplication, and a multi-page editor with HTML export. HTML is the only actual file export; PDF is via the browser print dialog, and DOCX/PPTX are not claimed. The Video Studio saves workspace-owned briefs, scripts, storyboard scenes, voice and output settings, plus durable render request records. Workspace members can upload supported source images, video clips, and audio to private local storage, with tenant-owned metadata, MIME signature checks, and integrity verification. A local FFmpeg scene-rendering engine now assembles supplied images and clips with aspect-ratio sizing, titles, narration captions, cut/fade transitions, optional user music, progress reporting, cancellation, atomic file staging, and ffprobe quality checks. A capability check requires FFmpeg with an H.264 encoder and drawtext plus ffprobe; these binaries are not installed in the current environment, so rendering reports unavailable and the actual-file integration test is skipped. An opt-in durable worker, tenant-isolated queue claim, progress/cancel handling, export records, and preview/download flow are connected in code, but the worker is not configured or running because FFmpeg/ffprobe are absent. No rendered video, synthesized speech, or AI-generated image/video is currently claimed.

The original dashboard remains available at `/`. Without a selected workspace, its legacy create/list/delete flow still uses browser `localStorage`. When a signed-in member opens a workspace from `/workspaces`, project configurations use PostgreSQL, membership-checked APIs, and workspace-level RLS. Local projects can be copied into that workspace by an idempotent import that leaves browser storage intact. Workspace brand profiles can be created, edited, listed, and deleted by owners/admins, with members limited to viewing them. Members can create, edit, list, and delete content drafts; drafts may be linked to same-workspace projects and brand profiles. If an explicitly configured local provider is available, a first draft can be generated and saved, with provider and token usage metadata. Generated content remains editable and must be reviewed; the deterministic development demo is explicitly not AI-generated and cannot run in production. Design documents save pages, selected templates, and same-workspace brand associations; users can search/categorize templates, preview, customize, duplicate and export editable HTML. Video briefs, scripts and storyboards can be edited; private source images, clips and audio can be uploaded. A conventional FFmpeg assembly engine and durable render worker are implemented, including preview/download APIs, but render requests remain unavailable until the required local FFmpeg tools and worker credentials are configured. No actual render has yet been verified in the current environment. Most other sidebar sections remain navigation placeholders that show the overview.

The workspace project form now defaults to General Business, uses general examples, and accepts open-ended industry names. The product still has no versioned industry-pack catalog or customer-configurable pack contract. The sidebar's “Lead Integration” label remains a placeholder that does not communicate optional, multiple connectors. These are remaining product gaps; the account and workspace data model has no Real Estate-specific fields.

The account and workspace routes establish the first tenant-aware foundation. Workspace-selected project management, brands, project import, content drafts, design documents, video projects, and render-request records use tenant-scoped server storage. This is not yet a commercial multi-tenant SaaS release: workspace member invitations, content review/version history, AI credits and hard spending caps, verified PDF/DOCX/PPTX exports, video rendering/voice generation/background workers, publishing, analytics, billing, and production email are not implemented. Continue integrating capabilities carefully while preserving the legacy route.

## Roadmap

See [ROADMAP.md](./ROADMAP.md) for the proposed phases, dependencies, milestones, and MVP boundary.

The multi-modal creation target—including text/image/video/document inputs, transformation workflows, shared assets, and verifiable editable exports—is recorded in [MULTIMODAL_CREATION_REQUIREMENTS.md](./MULTIMODAL_CREATION_REQUIREMENTS.md). Those requirements describe the product target; they do not imply unsupported providers or exports are available today.
