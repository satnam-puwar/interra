CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS "cad_core"."jurisdictions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID NOT NULL,
  "version" int NOT NULL DEFAULT 1,
  "status" boolean DEFAULT true,
  "jurisdiction_type" UUID NOT NULL REFERENCES "cad_core"."jurisdiction_type"("id"),
  "value" TEXT NOT NULL,
  "description" TEXT,
  "geom" geometry(MultiPolygon, 4326),
  "geometry_style" UUID NOT NULL REFERENCES "cad_core"."geometry_style"("id"),
  "is_deleted" Boolean NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS "idx_jurisdictions_tenant_id" ON "cad_core"."jurisdictions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "idx_jurisdictions_jurisdiction_type" ON "cad_core"."jurisdictions" ("jurisdiction_type");
CREATE INDEX IF NOT EXISTS "idx_jurisdictions_geometry_style" ON "cad_core"."jurisdictions" ("geometry_style");
CREATE INDEX IF NOT EXISTS "idx_jurisdictions_geom"
  ON "cad_core"."jurisdictions"
  USING GIST ("geom");

CREATE OR REPLACE FUNCTION "cad_core".trigger_jurisdictions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_jurisdictions_updated_at
    BEFORE UPDATE ON "cad_core"."jurisdictions"
    FOR EACH ROW
    EXECUTE FUNCTION "cad_core".trigger_jurisdictions_updated_at();