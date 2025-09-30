CREATE TABLE IF NOT EXISTS "core"."incident_counties" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID NOT NULL REFERENCES "core"."incidents"(id),
    county_id UUID NOT NULL REFERENCES "lookup"."counties"(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_counties_tenant_id ON "core"."incident_counties" (tenant_id);
CREATE INDEX idx_incident_counties_incident_id ON "core"."incident_counties" (incident_id);
CREATE INDEX idx_incident_counties_county_id ON "core"."incident_counties" (county_id);
CREATE INDEX idx_incident_counties_created_by ON "core"."incident_counties" (created_by);
CREATE INDEX idx_incident_counties_updated_by ON "core"."incident_counties" (updated_by);
CREATE INDEX idx_incident_counties_created_at ON "core"."incident_counties" (created_at);
CREATE INDEX idx_incident_counties_updated_at ON "core"."incident_counties" (updated_at);
CREATE INDEX idx_incident_counties_deleted_at ON "core"."incident_counties" (deleted_at);
CREATE UNIQUE INDEX idx_incident_counties_incident_county ON "core"."incident_counties" (incident_id, county_id);

CREATE OR REPLACE FUNCTION "core".trigger_incident_counties_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_counties_updated_at
    BEFORE UPDATE ON "core"."incident_counties"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_counties_updated_at();