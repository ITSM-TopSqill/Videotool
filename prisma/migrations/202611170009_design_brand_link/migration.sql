ALTER TABLE "design_documents" ADD COLUMN "brand_id" UUID;
ALTER TABLE "design_documents"
  ADD CONSTRAINT "design_documents_brand_id_fkey"
  FOREIGN KEY ("brand_id") REFERENCES "brands"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "design_documents_brand_id_idx" ON "design_documents"("brand_id");

DROP POLICY "design_documents_member_access" ON "design_documents";
CREATE POLICY "design_documents_member_access" ON "design_documents"
    FOR ALL USING (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "design_documents"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
      )
    )
    WITH CHECK (
      "organization_id"::text = NULLIF(current_setting('app.organization_id', true), '')
      AND EXISTS (
        SELECT 1 FROM "memberships" m
        WHERE m."organization_id" = "design_documents"."organization_id"
          AND m."user_id" = NULLIF(current_setting('app.user_id', true), '')
      )
      AND EXISTS (
        SELECT 1 FROM "workspaces" w
        WHERE w."organization_id" = "design_documents"."organization_id"
          AND w."id" = "design_documents"."workspace_id"
      )
      AND (
        "brand_id" IS NULL OR EXISTS (
          SELECT 1 FROM "brands" b
          WHERE b."id" = "design_documents"."brand_id"
            AND b."organization_id" = "design_documents"."organization_id"
            AND b."workspace_id" = "design_documents"."workspace_id"
        )
      )
    );
