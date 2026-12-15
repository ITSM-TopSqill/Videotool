CREATE TABLE "workspace_templates" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "format" TEXT NOT NULL,
  "content" JSONB NOT NULL,
  "asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "workspace_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workspace_templates_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
    REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "workspace_templates_kind_check" CHECK ("kind" IN ('CREATIVE', 'DOCUMENT'))
);

CREATE UNIQUE INDEX "workspace_templates_organization_id_workspace_id_id_key"
  ON "workspace_templates"("organization_id", "workspace_id", "id");
CREATE UNIQUE INDEX "workspace_templates_organization_id_workspace_id_name_key"
  ON "workspace_templates"("organization_id", "workspace_id", "name");
CREATE INDEX "workspace_templates_organization_id_workspace_id_kind_updated_at_idx"
  ON "workspace_templates"("organization_id", "workspace_id", "kind", "updated_at");

ALTER TABLE "workspace_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_templates" FORCE ROW LEVEL SECURITY;
CREATE POLICY "workspace_templates_member_access" ON "workspace_templates"
  FOR ALL USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "workspace_templates"."organization_id"
        AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
    )
  )
  WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "workspace_templates"."organization_id"
        AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
    )
    AND EXISTS (
      SELECT 1 FROM "workspaces" w
      WHERE w."organization_id" = "workspace_templates"."organization_id"
        AND w."id" = "workspace_templates"."workspace_id"
    )
  );
