CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS "cad_core"."regions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID NOT NULL,
  "version" int NOT NULL,
  "status" boolean DEFAULT true,
  "region_type" UUID NOT NULL REFERENCES "cad_core"."region_type"("id"),
  "value" TEXT NOT NULL,
  "description" TEXT,
  "geom" geometry(MultiPolygon, 4326),
  "geometry_style" UUID NOT NULL REFERENCES "cad_core"."geometry_style"("id"),
  "is_deleted" Boolean NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS "idx_regions_tenant_id" ON "cad_core"."regions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_regions_region_type" ON "cad_core"."regions" ("region_type");
CREATE INDEX IF NOT EXISTS "idx_regions_geometry_style" ON "cad_core"."regions" ("geometry_style");
CREATE INDEX IF NOT EXISTS "idx_regions_geom"
  ON "cad_core"."regions"
  USING GIST ("geom");

CREATE OR REPLACE FUNCTION "cad_core".trigger_regions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_regions_updated_at
    BEFORE UPDATE ON "cad_core"."regions"
    FOR EACH ROW
    EXECUTE FUNCTION "cad_core".trigger_regions_updated_at();