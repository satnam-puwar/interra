CREATE TABLE IF NOT EXISTS "incident"."incident_metadata_wildfire" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    cause UUID REFERENCES "incident"."cause_of_fire"(id),
    acres_burned INTEGER,
    fuel_type TEXT,
    containment_percentage DECIMAL NOT NULL,
    expected_full_containment_date TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_metadata_wildfire_tenant_id ON "incident"."incident_metadata_wildfire" (tenant_id);
CREATE INDEX idx_incident_metadata_wildfire_incident_id ON "incident"."incident_metadata_wildfire" (incident_id);
CREATE INDEX idx_incident_metadata_wildfire_cause ON "incident"."incident_metadata_wildfire" (cause);
CREATE INDEX idx_incident_metadata_wildfire_created_at ON "incident"."incident_metadata_wildfire" (created_at);
CREATE INDEX idx_incident_metadata_wildfire_deleted_at ON "incident"."incident_metadata_wildfire" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_metadata_wildfire_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_metadata_wildfire_updated_at
    BEFORE UPDATE ON "incident"."incident_metadata_wildfire"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_metadata_wildfire_updated_at();