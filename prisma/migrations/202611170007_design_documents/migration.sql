CREATE TABLE "design_documents" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'editorial',
    "pages" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "design_documents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "design_documents_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
      REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "design_documents_organization_id_workspace_id_id_key"
  ON "design_documents"("organization_id", "workspace_id", "id");
CREATE INDEX "design_documents_organization_id_workspace_id_updated_at_idx"
  ON "design_documents"("organization_id", "workspace_id", "updated_at");

ALTER TABLE "design_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "design_documents" FORCE ROW LEVEL SECURITY;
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
    );
