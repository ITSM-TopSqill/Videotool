CREATE TYPE "membership_role" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');
CREATE TYPE "industry_selection_type" AS ENUM ('GENERAL_BUSINESS', 'CUSTOM_INDUSTRY', 'INDUSTRY_PACK');

CREATE TABLE "auth_users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "image" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "auth_users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" TEXT NOT NULL,
    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "auth_accounts" (
    "id" TEXT NOT NULL,
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMP(3),
    "refresh_token_expires_at" TIMESTAMP(3),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "auth_accounts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "auth_verifications" (
    "id" TEXT NOT NULL,
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "auth_verifications_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "creator_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "workspaces" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "memberships" (
    "organization_id" UUID NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "membership_role" NOT NULL DEFAULT 'MEMBER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "memberships_pkey" PRIMARY KEY ("organization_id", "user_id")
);

CREATE TABLE "workspace_industries" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "selection_type" "industry_selection_type" NOT NULL DEFAULT 'GENERAL_BUSINESS',
    "industry_pack_id" TEXT,
    "custom_industry_name" TEXT,
    "updated_by_user_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "workspace_industries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "workspace_industries_choice_check" CHECK (
        ("selection_type" = 'GENERAL_BUSINESS' AND "industry_pack_id" IS NULL AND "custom_industry_name" IS NULL)
        OR ("selection_type" = 'CUSTOM_INDUSTRY' AND "industry_pack_id" IS NULL AND length(trim("custom_industry_name")) > 0)
        OR ("selection_type" = 'INDUSTRY_PACK' AND length(trim("industry_pack_id")) > 0 AND "custom_industry_name" IS NULL)
    )
);

CREATE UNIQUE INDEX "auth_users_email_key" ON "auth_users"("email");
CREATE UNIQUE INDEX "auth_sessions_token_key" ON "auth_sessions"("token");
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions"("user_id");
CREATE UNIQUE INDEX "auth_accounts_provider_id_account_id_key" ON "auth_accounts"("provider_id", "account_id");
CREATE INDEX "auth_accounts_user_id_idx" ON "auth_accounts"("user_id");
CREATE INDEX "auth_verifications_identifier_idx" ON "auth_verifications"("identifier");
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
CREATE UNIQUE INDEX "workspaces_organization_id_slug_key" ON "workspaces"("organization_id", "slug");
CREATE UNIQUE INDEX "workspaces_organization_id_id_key" ON "workspaces"("organization_id", "id");
CREATE INDEX "workspaces_organization_id_idx" ON "workspaces"("organization_id");
CREATE INDEX "memberships_user_id_idx" ON "memberships"("user_id");
CREATE UNIQUE INDEX "workspace_industries_organization_id_workspace_id_key" ON "workspace_industries"("organization_id", "workspace_id");
CREATE INDEX "workspace_industries_industry_pack_id_idx" ON "workspace_industries"("industry_pack_id");

ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_creator_user_id_fkey" FOREIGN KEY ("creator_user_id") REFERENCES "auth_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "workspace_industries" ADD CONSTRAINT "workspace_industries_organization_id_workspace_id_fkey" FOREIGN KEY ("organization_id", "workspace_id") REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "workspace_industries" ADD CONSTRAINT "workspace_industries_updated_by_user_id_fkey" FOREIGN KEY ("updated_by_user_id") REFERENCES "auth_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "organizations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organizations" FORCE ROW LEVEL SECURITY;
ALTER TABLE "workspaces" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspaces" FORCE ROW LEVEL SECURITY;
ALTER TABLE "memberships" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "memberships" FORCE ROW LEVEL SECURITY;
ALTER TABLE "workspace_industries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_industries" FORCE ROW LEVEL SECURITY;

CREATE POLICY "organizations_read_member_or_creator" ON "organizations"
    FOR SELECT USING (
        (
            "creator_user_id" = NULLIF(current_setting('app.user_id', true), '')
            AND "id"::text = NULLIF(current_setting('app.organization_bootstrap_id', true), '')
        )
        OR EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "organizations"."id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
        )
    );
CREATE POLICY "organizations_create_by_current_user" ON "organizations"
    FOR INSERT WITH CHECK ("creator_user_id" = NULLIF(current_setting('app.user_id', true), ''));
CREATE POLICY "organizations_update_admin" ON "organizations"
    FOR UPDATE USING (
        EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "organizations"."id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    ) WITH CHECK (
        EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "organizations"."id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    );

CREATE POLICY "memberships_read_self_or_current_organization" ON "memberships"
    FOR SELECT USING (
        "user_id" = NULLIF(current_setting('app.user_id', true), '')
        OR "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    );
CREATE POLICY "memberships_create_owner_for_own_organization" ON "memberships"
    FOR INSERT WITH CHECK (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND "user_id" = NULLIF(current_setting('app.user_id', true), '')
        AND "role" = 'OWNER'
        AND EXISTS (
            SELECT 1 FROM "organizations" o
            WHERE o."id" = "memberships"."organization_id"
              AND o."creator_user_id" = NULLIF(current_setting('app.user_id', true), '')
        )
    );

CREATE POLICY "workspaces_read_current_member" ON "workspaces"
    FOR SELECT USING (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspaces"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
        )
    );
CREATE POLICY "workspaces_create_admin" ON "workspaces"
    FOR INSERT WITH CHECK (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspaces"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    );
CREATE POLICY "workspaces_update_admin" ON "workspaces"
    FOR UPDATE USING (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspaces"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    ) WITH CHECK (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspaces"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    );

CREATE POLICY "workspace_industries_read_member" ON "workspace_industries"
    FOR SELECT USING (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspace_industries"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
        )
    );
CREATE POLICY "workspace_industries_create_admin" ON "workspace_industries"
    FOR INSERT WITH CHECK (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspace_industries"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    );
CREATE POLICY "workspace_industries_update_admin" ON "workspace_industries"
    FOR UPDATE USING (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspace_industries"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    ) WITH CHECK (
        "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
        AND EXISTS (
            SELECT 1 FROM "memberships" m
            WHERE m."organization_id" = "workspace_industries"."organization_id"
              AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
              AND m."role" IN ('OWNER', 'ADMIN')
        )
    );
