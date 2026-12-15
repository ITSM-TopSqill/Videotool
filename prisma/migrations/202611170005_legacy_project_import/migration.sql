ALTER TABLE "projects" ADD COLUMN "legacy_id" TEXT;

CREATE UNIQUE INDEX "projects_organization_id_workspace_id_legacy_id_key"
  ON "projects"("organization_id", "workspace_id", "legacy_id");
