CREATE TABLE IF NOT EXISTS "cad_core"."stations_jurisdictions"(
  "id" UUID NOT NULL PRIMARY KEY DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID NOT NULL,
  "version" int NOT NULL,
  "active" boolean DEFAULT true,
  "station_id" UUID NOT NULL REFERENCES "cad_core"."stations"("id"),
  "jurisdiction_id" UUID NOT NULL REFERENCES "cad_core"."jurisdictions"("id"),
  "is_deleted" Boolean NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_stations_jurisdictions_tenant_id ON "cad_core"."stations_jurisdictions" ("tenant_id");
CREATE INDEX IF NOT EXISTS idx_stations_jurisdictions_station_id ON "cad_core"."stations_jurisdictions" ("station_id");
CREATE INDEX IF NOT EXISTS idx_stations_jurisdictions_jurisdiction_id ON "cad_core"."stations_jurisdictions" ("jurisdiction_id");
-- Composite unique index to ensure a station cannot be linked to the same jurisdiction more than once
CREATE UNIQUE INDEX IF NOT EXISTS uq_stations_jurisdictions_station_jurisdiction ON "cad_core"."stations_jurisdictions" ("station_id", "jurisdiction_id") WHERE active = true AND is_deleted = false;

CREATE OR REPLACE FUNCTION "cad_core".trigger_stations_jurisdictions_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stations_jurisdictions_updated_at
BEFORE UPDATE ON "cad_core"."stations_jurisdictions"
FOR EACH ROW
EXECUTE FUNCTION "cad_core".trigger_stations_jurisdictions_updated_at();