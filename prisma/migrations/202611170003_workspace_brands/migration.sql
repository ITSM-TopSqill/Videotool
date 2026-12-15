CREATE TABLE "brands" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "audience" TEXT NOT NULL DEFAULT '',
    "voice" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "brands_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "brands_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
      REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "brands_organization_id_workspace_id_id_key"
  ON "brands"("organization_id", "workspace_id", "id");
CREATE INDEX "brands_organization_id_workspace_id_created_at_idx"
  ON "brands"("organization_id", "workspace_id", "created_at");

ALTER TABLE "brands" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "brands" FORCE ROW LEVEL SECURITY;

CREATE POLICY "brands_member_read" ON "brands"
    FOR SELECT USING (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "brands"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
      )
    );

CREATE POLICY "brands_admin_manage" ON "brands"
    FOR ALL USING (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "brands"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
          AND m."role" IN ('OWNER', 'ADMIN')
      )
    )
    WITH CHECK (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "brands"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
          AND m."role" IN ('OWNER', 'ADMIN')
      )
      AND EXISTS (
        SELECT 1 FROM "workspaces" w
        WHERE w."organization_id" = "brands"."organization_id"
          AND w."id" = "brands"."workspace_id"
      )
    );
