CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS "core"."regions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL REFERENCES "identity"."tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID NOT NULL,
  "version" int NOT NULL,
  "status" boolean DEFAULT true,
  "region_type" UUID NOT NULL REFERENCES "core"."region_type"("id"),
  "value" TEXT NOT NULL,
  "description" TEXT,
  "geom" geometry(MultiPolygon, 4326),
  "geometry_style" UUID NOT NULL REFERENCES "core"."geometry_style"("id"),
  "deleted" boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS "idx_regions_tenant_id" ON "core"."regions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_regions_region_type" ON "core"."regions" ("region_type");
CREATE INDEX IF NOT EXISTS "idx_regions_geometry_style" ON "core"."regions" ("geometry_style");

CREATE OR REPLACE FUNCTION "core".trigger_regions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_regions_updated_at
    BEFORE UPDATE ON "core"."regions"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_regions_updated_at();