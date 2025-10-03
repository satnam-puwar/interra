CREATE TABLE IF NOT EXISTS "core"."incident_assigned_resources" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID REFERENCES "core"."incidents"(id),
    type UUID NOT NULL REFERENCES "core"."assigned_resource_types"(id),
    quantity INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_assigned_resources_tenant_id ON "core"."incident_assigned_resources" (tenant_id);
CREATE INDEX idx_incident_assigned_resources_incident_id ON "core"."incident_assigned_resources" (incident_id);
CREATE INDEX idx_incident_assigned_resources_type ON "core"."incident_assigned_resources" (type);
CREATE INDEX idx_incident_assigned_resources_created_by ON "core"."incident_assigned_resources" (created_by);
CREATE INDEX idx_incident_assigned_resources_updated_by ON "core"."incident_assigned_resources" (updated_by);
CREATE INDEX idx_incident_assigned_resources_created_at ON "core"."incident_assigned_resources" (created_at);
CREATE INDEX idx_incident_assigned_resources_updated_at ON "core"."incident_assigned_resources" (updated_at);
CREATE INDEX idx_incident_assigned_resources_deleted_at ON "core"."incident_assigned_resources" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_incident_assigned_resources_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_assigned_resources_updated_at
    BEFORE UPDATE ON "core"."incident_assigned_resources"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_assigned_resources_updated_at();