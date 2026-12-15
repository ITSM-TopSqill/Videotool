ALTER TABLE "design_documents"
ADD COLUMN "source_asset_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "asset_usages" DROP CONSTRAINT "asset_usages_studio_check";
ALTER TABLE "asset_usages" ADD CONSTRAINT "asset_usages_studio_check"
CHECK ("studio" IN ('CONTENT', 'CREATIVE', 'BROCHURE', 'PRESENTATION', 'VIDEO', 'PROJECT', 'TEMPLATE', 'BROCHURE_SOURCE'));
