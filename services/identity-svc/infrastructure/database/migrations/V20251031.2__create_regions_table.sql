CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS "identity"."regions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL REFERENCES "identity"."tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "modified_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "modified_by" UUID NOT NULL,
  "version" int NOT NULL,
  "title" boolean DEFAULT true,
  "region_type" UUID NOT NULL REFERENCES "identity"."region_type"("id"),
  "value" TEXT NOT NULL,
  "description" TEXT,
  "geom" geometry(MultiPolygon, 4326),
  "geometry_style" UUID NOT NULL REFERENCES "identity"."geometry_style"("id"),
  "deleted" boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS "idx_regions_tenant_id" ON "identity"."regions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_regions_region_type" ON "identity"."regions" ("region_type");
CREATE INDEX IF NOT EXISTS "idx_regions_geometry_style" ON "identity"."regions" ("geometry_style");

CREATE OR REPLACE FUNCTION "identity".trigger_regions_modified_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.modified_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_regions_modified_at
    BEFORE UPDATE ON "identity"."regions"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_regions_modified_at();