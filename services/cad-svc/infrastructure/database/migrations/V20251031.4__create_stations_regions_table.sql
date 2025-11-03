CREATE TABLE IF NOT EXISTS "core"."stations_regions"(
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" uuid NOT NULL REFERENCES "identity"."tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" uuid NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" uuid NOT NULL,
  "version" int NOT NULL,
  "active" boolean DEFAULT true,
  "station_id" uuid NOT NULL REFERENCES "core"."stations"("id"),
  "region_id" uuid NOT NULL REFERENCES "core"."regions"("id"),
  "deleted" boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_stations_regions_tenant_id ON "core"."stations_regions" ("tenant_id");
CREATE INDEX IF NOT EXISTS idx_stations_regions_station_id ON "core"."stations_regions" ("station_id");
CREATE INDEX IF NOT EXISTS idx_stations_regions_region_id ON "core"."stations_regions" ("region_id");

CREATE OR REPLACE FUNCTION "core".trigger_stations_regions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stations_regions_updated_at
BEFORE UPDATE ON "core"."stations_regions"
FOR EACH ROW
EXECUTE FUNCTION "core".trigger_stations_regions_updated_at();