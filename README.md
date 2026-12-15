# Universal AI Studio

Universal AI Studio is a universal content creation and marketing platform. This repository currently includes the original browser-based dashboard plus a first full-stack account and workspace foundation.

## Local setup

1. Install Node.js 22 or newer and PostgreSQL 15 or newer.
2. In PostgreSQL, create a migration login and a separate app login. The app login must not be a superuser and must not have `BYPASSRLS`. For a local development database, connect as your PostgreSQL administrator and run:

   ```sql
   CREATE ROLE uas_migrator LOGIN PASSWORD 'choose-a-local-password';
   CREATE ROLE uas_app LOGIN PASSWORD 'choose-a-local-password' NOSUPERUSER NOBYPASSRLS;
   CREATE DATABASE universal_ai_studio OWNER uas_migrator;
   GRANT CONNECT ON DATABASE universal_ai_studio TO uas_app;
   ```

3. Copy `.env.example` to `.env.local`. Use the same local passwords in both database URLs, and generate a private random `BETTER_AUTH_SECRET` of at least 32 characters. Keep `.env.local` private.
4. Install dependencies and generate the Prisma client:

   ```powershell
   npm install
   npm run db:generate
   npm run db:migrate
   ```

5. After the first migration, grant the app role access to the app schema and tables:

   ```sql
   GRANT USAGE ON SCHEMA public TO uas_app;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO uas_app;
   REVOKE ALL ON TABLE _prisma_migrations FROM uas_app;
   ALTER DEFAULT PRIVILEGES FOR ROLE uas_migrator IN SCHEMA public
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO uas_app;
   ```

6. Start the app with `npm run dev`. The existing dashboard remains at `/`. Registration is at `/register`; local verification and password-reset links are printed in the development server terminal because no email provider is configured.

The local console email sender is only a development aid. To send real verification and password-reset emails, verify a sending domain with [Resend](https://resend.com/docs/dashboard/domains/introduction), then set `ACCOUNT_EMAIL_MODE="resend"`, `RESEND_API_KEY`, and `ACCOUNT_EMAIL_FROM` in `.env.local`. Keep the API key server-side and restart the dev server after changing the environment. Resend's current free plan includes up to 3,000 transactional emails per month, capped at 100 per day; check its [current pricing](https://resend.com/pricing) before enabling paid overages. No paid service is activated by this project.

## Tenant isolation

Tenant API operations use an authenticated user ID and organization membership. Prisma tenant operations run in a transaction that sets PostgreSQL's tenant context with transaction-local settings. Row-level security policies filter organization, workspace, membership, and industry-preference records. Do not run the application using a database owner/superuser role in production: those roles can bypass row-level security. Use a separate, tightly controlled migration identity.

The organization is the stable future billing boundary. A workspace is the current product and future usage-metering boundary. Billing, subscriptions, payments, and credits are not implemented in this phase.

## Tests

`npm test` starts a temporary **real PostgreSQL** server from an open-source test-only package, applies the same RLS migration, creates a non-superuser application role, and checks that tenant data stays isolated even when a pooled connection is reused. It does not use SQLite or a mocked database.

`npm run lint` checks the code style. `npm run build` creates the production build.

## Dashboard and project storage

The root route preserves the original dashboard and its project create/list/delete flow. With no workspace selected, this legacy flow remains in browser `localStorage` so existing users keep their local project records. A signed-in user can open a workspace from `/workspaces`; that workspace's project configurations then load from PostgreSQL through authenticated APIs and tenant-scoped RLS.

The workspaces page also supports workspace brand profiles. Owners and admins can create, edit, and delete them; members can view them. Profiles store reusable business context such as the brand description, audience, and voice.

Workspace projects are saved configuration only. Existing localStorage projects can be copied into the selected workspace using the Projects import control. Importing never clears browser storage, and repeating it skips records already copied.

The workspace Content Studio supports manual draft creation/editing and optional provider-backed first drafts. No provider is enabled by default. For workflow testing, set `AI_TEXT_PROVIDER=development-demo` in a local development environment; its deterministic text is clearly marked as not AI-generated and is disabled in production. For local model use, configure `AI_TEXT_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://127.0.0.1:11434`, and `OLLAMA_MODEL` after installing and starting Ollama yourself. The adapter permits loopback endpoints only and makes server-side calls. No paid provider, API key, cloud service, or subscription is configured. Review the provider label and generated draft before using any content.

The workspace Design/Template Studio has searchable categorized starter layouts, workspace brand selection, multi-page editing, saved designs, duplication, and editable HTML download. Browser print can create a PDF, but there is no verified PDF/DOCX/PPTX export pipeline yet. The templates contain instructional placeholder copy and do not generate images.

The Video Studio stores a universal creative brief, editable script, storyboard scenes, voiceover/subtitle/music/brand settings, and idempotent render-request records in PostgreSQL. Duration is validated from 10 seconds through 30 minutes. Requested export resolution is stored as a target. When project-local or PATH FFmpeg/ffprobe are available and `VIDEO_RENDER_WORKER_ENABLED=true` with `VIDEO_WORKER_DATABASE_URL` (see `.env.example` and `prisma/video-worker-role-setup.sql`), render requests enter a durable queue and `npm run video:worker` assembles uploaded scene media into a private workspace MP4. That path is conventional media assembly, not AI video, speech synthesis, or generative motion. Without the worker, jobs remain in `WAITING_FOR_PROVIDER` with an honest status message. No paid AI/media provider is configured.

## Current status

See [PRODUCT_VISION.md](./PRODUCT_VISION.md), [ROADMAP.md](./ROADMAP.md), and [DEVELOPMENT_REPORT.md](./DEVELOPMENT_REPORT.md) for the universal product goals, milestone sequence, actual implementation status, tests, and remaining provider-dependent work.
