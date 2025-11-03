CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TYPE "core".statusType AS ENUM ('Operational', 'Under Construction', 'Out of Service');

CREATE TABLE IF NOT EXISTS "core"."stations"(
  "id" UUID PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL REFERENCES "identity"."tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_by" UUID NOT NULL,
  "version" int NOT NULL,
  "active" boolean DEFAULT true,
  "title" TEXT NOT NULL, 
  "description" TEXT,
  "identifier" TEXT,
  "status" "core".statusType,
  "start_date" DATE,
  "end_date" DATE,
  "agency_id" UUID NOT NULL REFERENCES "core"."agencies"("id"), 
  "address1" TEXT,
  "address2" TEXT,
  "city" TEXT,
  "state" UUID,
  "postal_code" TEXT,
  "county" UUID,
  "country" UUID,
  "staffing_level" int,
  "geom" geometry(Point, 4326),
  "deleted_at" TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_stations_tenant_id ON "core"."stations" ("tenant_id");
CREATE INDEX IF NOT EXISTS idx_stations_agency ON "core"."stations" ("agency_id");

CREATE OR REPLACE FUNCTION "core".trigger_stations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stations_updated_at
BEFORE UPDATE ON "core"."stations"
FOR EACH ROW
EXECUTE FUNCTION "core".trigger_stations_updated_at();