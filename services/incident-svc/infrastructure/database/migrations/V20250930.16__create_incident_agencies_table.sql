CREATE TABLE IF NOT EXISTS "core"."incident_agencies" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID NOT NULL REFERENCES "core"."incidents"(id),
    agency_id UUID NOT NULL REFERENCES "core"."agencies"(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_agencies_tenant_id ON "core"."incident_agencies" (tenant_id);
CREATE INDEX idx_incident_agencies_incident_id ON "core"."incident_agencies" (incident_id);
CREATE INDEX idx_incident_agencies_agency_id ON "core"."incident_agencies" (agency_id);
CREATE INDEX idx_incident_agencies_created_by ON "core"."incident_agencies" (created_by);
CREATE INDEX idx_incident_agencies_updated_by ON "core"."incident_agencies" (updated_by);
CREATE INDEX idx_incident_agencies_created_at ON "core"."incident_agencies" (created_at);
CREATE INDEX idx_incident_agencies_updated_at ON "core"."incident_agencies" (updated_at);
CREATE INDEX idx_incident_agencies_deleted_at ON "core"."incident_agencies" (deleted_at);
CREATE UNIQUE INDEX idx_incident_agencies_incident_agency
    ON "core"."incident_agencies" (incident_id, agency_id)
    WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION "core".trigger_incident_agencies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_agencies_updated_at
    BEFORE UPDATE ON "core"."incident_agencies"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_agencies_updated_at();