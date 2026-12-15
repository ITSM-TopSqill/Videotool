CREATE TABLE "creative_designs" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "creative_type" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "brief" JSONB NOT NULL,
    "aspect_ratio" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "brand_id" UUID,
    "source_asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "output_asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "design_state" JSONB NOT NULL,
    "generation_provider_id" TEXT,
    "created_by_user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "creative_designs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "creative_designs_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
      REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "creative_designs_brand_fkey" FOREIGN KEY ("brand_id")
      REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "creative_designs_dimensions_check" CHECK ("width" > 0 AND "height" > 0 AND "width" <= 4096 AND "height" <= 4096)
);

CREATE UNIQUE INDEX "creative_designs_organization_id_workspace_id_id_key"
  ON "creative_designs"("organization_id", "workspace_id", "id");
CREATE INDEX "creative_designs_organization_id_workspace_id_updated_at_idx"
  ON "creative_designs"("organization_id", "workspace_id", "updated_at");
CREATE INDEX "creative_designs_brand_id_idx" ON "creative_designs"("brand_id");

ALTER TABLE "creative_designs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "creative_designs" FORCE ROW LEVEL SECURITY;
CREATE POLICY "creative_designs_member_access" ON "creative_designs"
    FOR ALL USING (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "creative_designs"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
      )
    )
    WITH CHECK (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "creative_designs"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
      )
      AND EXISTS (
        SELECT 1 FROM "workspaces" w
        WHERE w."organization_id" = "creative_designs"."organization_id"
          AND w."id" = "creative_designs"."workspace_id"
      )
      AND (
        "brand_id" IS NULL OR EXISTS (
          SELECT 1 FROM "brands" b
          WHERE b."id" = "creative_designs"."brand_id"
            AND b."organization_id" = "creative_designs"."organization_id"
            AND b."workspace_id" = "creative_designs"."workspace_id"
        )
      )
    );
