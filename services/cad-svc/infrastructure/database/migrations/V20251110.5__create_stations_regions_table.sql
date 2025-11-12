CREATE TABLE IF NOT EXISTS "cad_core"."stations_regions"(
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID NOT NULL,
  "version" int NOT NULL,
  "active" boolean DEFAULT true,
  "station_id" UUID NOT NULL REFERENCES "cad_core"."stations"("id"),
  "region_id" UUID NOT NULL REFERENCES "cad_core"."regions"("id"),
  "is_deleted" Boolean NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_stations_regions_tenant_id ON "cad_core"."stations_regions" ("tenant_id");
CREATE INDEX IF NOT EXISTS idx_stations_regions_station_id ON "cad_core"."stations_regions" ("station_id");
CREATE INDEX IF NOT EXISTS idx_stations_regions_region_id ON "cad_core"."stations_regions" ("region_id");
-- Composite unique index to ensure a station cannot be linked to the same region more than once
CREATE UNIQUE INDEX IF NOT EXISTS uq_stations_regions_station_region ON "cad_core"."stations_regions" ("station_id", "region_id") WHERE active = true AND is_deleted = false;

CREATE OR REPLACE FUNCTION "cad_core".trigger_stations_regions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stations_regions_updated_at
BEFORE UPDATE ON "cad_core"."stations_regions"
FOR EACH ROW
EXECUTE FUNCTION "cad_core".trigger_stations_regions_updated_at();