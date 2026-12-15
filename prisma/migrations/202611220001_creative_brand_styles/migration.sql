CREATE TABLE "creative_brand_styles" (
  "id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "workspace_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "settings" JSONB NOT NULL,
  "created_by_user_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creative_brand_styles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creative_brand_styles_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
    REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "creative_brand_styles_settings_object_check" CHECK (jsonb_typeof("settings") = 'object')
);

CREATE UNIQUE INDEX "creative_brand_styles_organization_id_workspace_id_id_key"
  ON "creative_brand_styles"("organization_id", "workspace_id", "id");
CREATE UNIQUE INDEX "creative_brand_styles_organization_id_workspace_id_name_key"
  ON "creative_brand_styles"("organization_id", "workspace_id", "name");
CREATE INDEX "creative_brand_styles_organization_id_workspace_id_updated_at_idx"
  ON "creative_brand_styles"("organization_id", "workspace_id", "updated_at");

ALTER TABLE "creative_brand_styles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "creative_brand_styles" FORCE ROW LEVEL SECURITY;
CREATE POLICY "creative_brand_styles_member_access" ON "creative_brand_styles"
  FOR ALL USING (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "creative_brand_styles"."organization_id"
        AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
    )
  )
  WITH CHECK (
    "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
    AND EXISTS (
      SELECT 1 FROM "memberships" m
      WHERE m."organization_id" = "creative_brand_styles"."organization_id"
        AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
    )
    AND EXISTS (
      SELECT 1 FROM "workspaces" w
      WHERE w."organization_id" = "creative_brand_styles"."organization_id"
        AND w."id" = "creative_brand_styles"."workspace_id"
    )
  );
