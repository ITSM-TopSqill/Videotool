ALTER TABLE "content_drafts"
  ADD COLUMN "project_id" UUID,
  ADD COLUMN "brand_id" UUID,
  ADD COLUMN "generation_brief" TEXT,
  ADD COLUMN "generation_tone" TEXT,
  ADD COLUMN "generation_platform" TEXT,
  ADD COLUMN "generation_provider_id" TEXT,
  ADD COLUMN "generation_input_tokens" INTEGER,
  ADD COLUMN "generation_output_tokens" INTEGER;

ALTER TABLE "content_drafts"
  ADD CONSTRAINT "content_drafts_project_id_fkey"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "content_drafts_brand_id_fkey"
    FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "content_drafts_project_id_idx" ON "content_drafts"("project_id");
CREATE INDEX "content_drafts_brand_id_idx" ON "content_drafts"("brand_id");

DROP POLICY "content_drafts_member_access" ON "content_drafts";
CREATE POLICY "content_drafts_member_access" ON "content_drafts"
    FOR ALL USING (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "content_drafts"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
      )
    )
    WITH CHECK (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "content_drafts"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
      )
      AND EXISTS (
        SELECT 1 FROM "workspaces" w
        WHERE w."organization_id" = "content_drafts"."organization_id"
          AND w."id" = "content_drafts"."workspace_id"
      )
      AND (
        "project_id" IS NULL OR EXISTS (
          SELECT 1 FROM "projects" p
          WHERE p."id" = "content_drafts"."project_id"
            AND p."organization_id" = "content_drafts"."organization_id"
            AND p."workspace_id" = "content_drafts"."workspace_id"
        )
      )
      AND (
        "brand_id" IS NULL OR EXISTS (
          SELECT 1 FROM "brands" b
          WHERE b."id" = "content_drafts"."brand_id"
            AND b."organization_id" = "content_drafts"."organization_id"
            AND b."workspace_id" = "content_drafts"."workspace_id"
        )
      )
    );
