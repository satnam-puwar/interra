CREATE TABLE IF NOT EXISTS "core"."incident_metadata_wildfire" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID REFERENCES "core"."incidents"(id),
    cause UUID REFERENCES "core"."cause_of_fire"(id),
    acres_burned INTEGER,
    fuel_type TEXT,
    containment_percentage DECIMAL NOT NULL DEFAULT 0,
    expected_full_containment_date TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_metadata_wildfire_tenant_id ON "core"."incident_metadata_wildfire" (tenant_id);
CREATE INDEX idx_incident_metadata_wildfire_incident_id ON "core"."incident_metadata_wildfire" (incident_id);
CREATE INDEX idx_incident_metadata_wildfire_cause ON "core"."incident_metadata_wildfire" (cause);
CREATE INDEX idx_incident_metadata_wildfire_created_by ON "core"."incident_metadata_wildfire" (created_by);
CREATE INDEX idx_incident_metadata_wildfire_updated_by ON "core"."incident_metadata_wildfire" (updated_by);
CREATE INDEX idx_incident_metadata_wildfire_created_at ON "core"."incident_metadata_wildfire" (created_at);
CREATE INDEX idx_incident_metadata_wildfire_updated_at ON "core"."incident_metadata_wildfire" (updated_at);
CREATE INDEX idx_incident_metadata_wildfire_deleted_at ON "core"."incident_metadata_wildfire" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_incident_metadata_wildfire_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_metadata_wildfire_updated_at
    BEFORE UPDATE ON "core"."incident_metadata_wildfire"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_metadata_wildfire_updated_at();