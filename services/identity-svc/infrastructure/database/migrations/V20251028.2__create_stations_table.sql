CREATE TABLE 'identity.stations' (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
  identifier TEXT,
  name TEXT NOT NULL,
  status TEXT,
  description TEXT,
  jurisdiction_level1_id UUID REFERENCES "identity"."jurisdiction_types"(id),
  jurisdiction_level2_id UUID REFERENCES "identity"."jurisdiction_types"(id),
  jurisdiction_level3_id UUID REFERENCES "identity"."jurisdiction_types"(id),
  jurisdiction_level4_id UUID REFERENCES "identity"."jurisdiction_types"(id),
  active_date DATE,
  address_line1 TEXT,
  address_line2 TEXT,
  city TEXT,
  state TEXT,
  postal_code TEXT,
  country TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  location GEOMETRY(Point, 4326),
  external_ids JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_stations_tenant ON "identity"."stations"(tenant_id);
CREATE INDEX idx_stations_location ON "identity"."stations" USING GIST(location);

CREATE OR REPLACE FUNCTION "identity".trigger_stations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_stations_updated_at
    BEFORE UPDATE ON "identity"."stations"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_stations_updated_at();