CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS "identity"."stations"(
  "id" UUID PRIMARY KEY NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL REFERENCES "identity"."tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_by" UUID NOT NULL,
  "modified_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "modified_by" UUID NOT NULL,
  "version" int NOT NULL,
  "active" boolean DEFAULT true,
  "title" TEXT NOT NULL, 
  "description" TEXT,
  "agency" UUID NOT NULL REFERENCES "identity"."agencies"("id"), 
  "address1" TEXT,
  "address2" TEXT,
  "city" TEXT,
  "state" UUID,
  "postal_code" TEXT,
  "county" UUID,
  "country" UUID,
  "staffing_level" int,
  "geom" geometry(Point, 4326),
  "deleted" boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_stations_tenant_id ON "identity"."stations" ("tenant_id");
CREATE INDEX IF NOT EXISTS idx_stations_agency ON "identity"."stations" ("agency");

CREATE OR REPLACE FUNCTION "identity".trigger_stations_modified_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.modified_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stations_modified_at
BEFORE UPDATE ON "identity"."stations"
FOR EACH ROW
EXECUTE FUNCTION "identity".trigger_stations_modified_at();