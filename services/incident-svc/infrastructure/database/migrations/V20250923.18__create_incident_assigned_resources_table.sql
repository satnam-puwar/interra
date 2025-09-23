CREATE TABLE IF NOT EXISTS "incident"."incident_assigned_resources" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    "type" UUID NOT NULL REFERENCES "incident"."assigned_resource_types"(id),
    quantity INTEGER,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_assigned_resources_tenant_id ON "incident"."incident_assigned_resources" (tenant_id);
CREATE INDEX idx_incident_assigned_resources_incident_id ON "incident"."incident_assigned_resources" (incident_id);
CREATE INDEX idx_incident_assigned_resources_type ON "incident"."incident_assigned_resources" ("type");
CREATE INDEX idx_incident_assigned_resources_created_at ON "incident"."incident_assigned_resources" (created_at);
CREATE INDEX idx_incident_assigned_resources_deleted_at ON "incident"."incident_assigned_resources" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_assigned_resources_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_assigned_resources_updated_at
    BEFORE UPDATE ON "incident"."incident_assigned_resources"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_assigned_resources_updated_at();