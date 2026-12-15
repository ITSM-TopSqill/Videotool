CREATE TABLE "content_drafts" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "content_type" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "content_drafts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "content_drafts_workspace_fkey" FOREIGN KEY ("organization_id", "workspace_id")
      REFERENCES "workspaces"("organization_id", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "content_drafts_organization_id_workspace_id_id_key"
  ON "content_drafts"("organization_id", "workspace_id", "id");
CREATE INDEX "content_drafts_organization_id_workspace_id_created_at_idx"
  ON "content_drafts"("organization_id", "workspace_id", "created_at");

ALTER TABLE "content_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "content_drafts" FORCE ROW LEVEL SECURITY;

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
    );
