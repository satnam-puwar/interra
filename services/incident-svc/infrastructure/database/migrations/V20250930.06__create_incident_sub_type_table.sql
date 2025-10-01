CREATE TABLE IF NOT EXISTS "core"."incident_sub_type" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_type_id UUID NOT NULL REFERENCES "core"."incident_type"(id),
    value TEXT NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_sub_type_tenant_id ON "core"."incident_sub_type" (tenant_id);
CREATE INDEX idx_incident_sub_type_incident_type_id ON "core"."incident_sub_type" (incident_type_id);
CREATE INDEX idx_incident_sub_type_value ON "core"."incident_sub_type" (value);
CREATE INDEX idx_incident_sub_type_active ON "core"."incident_sub_type" (active);
CREATE INDEX idx_incident_sub_type_created_by ON "core"."incident_sub_type" (created_by);
CREATE INDEX idx_incident_sub_type_updated_by ON "core"."incident_sub_type" (updated_by);
CREATE INDEX idx_incident_sub_type_created_at ON "core"."incident_sub_type" (created_at);
CREATE INDEX idx_incident_sub_type_updated_at ON "core"."incident_sub_type" (updated_at);
CREATE INDEX idx_incident_sub_type_deleted_at ON "core"."incident_sub_type" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_incident_sub_type_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_sub_type_updated_at
    BEFORE UPDATE ON "core"."incident_sub_type"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_sub_type_updated_at();