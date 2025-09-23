CREATE TABLE IF NOT EXISTS "incident"."incident_counties" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID NOT NULL REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    county_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_counties_tenant_id ON "incident"."incident_counties" (tenant_id);
CREATE INDEX idx_incident_counties_incident_id ON "incident"."incident_counties" (incident_id);
CREATE INDEX idx_incident_counties_county_id ON "incident"."incident_counties" (county_id);
CREATE INDEX idx_incident_counties_created_at ON "incident"."incident_counties" (created_at);
CREATE INDEX idx_incident_counties_deleted_at ON "incident"."incident_counties" (deleted_at);
CREATE UNIQUE INDEX idx_incident_counties_unique ON "incident"."incident_counties" (incident_id, county_id) WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION "incident".trigger_incident_counties_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_counties_updated_at
    BEFORE UPDATE ON "incident"."incident_counties"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_counties_updated_at();