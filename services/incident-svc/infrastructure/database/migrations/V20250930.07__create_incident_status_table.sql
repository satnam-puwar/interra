CREATE TABLE IF NOT EXISTS "core"."incident_status" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    value TEXT NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_status_tenant_id ON "core"."incident_status" (tenant_id);
CREATE INDEX idx_incident_status_value ON "core"."incident_status" (value);
CREATE INDEX idx_incident_status_active ON "core"."incident_status" (active);
CREATE INDEX idx_incident_status_created_by ON "core"."incident_status" (created_by);
CREATE INDEX idx_incident_status_updated_by ON "core"."incident_status" (updated_by);
CREATE INDEX idx_incident_status_created_at ON "core"."incident_status" (created_at);
CREATE INDEX idx_incident_status_updated_at ON "core"."incident_status" (updated_at);
CREATE INDEX idx_incident_status_deleted_at ON "core"."incident_status" (deleted_at);
CREATE UNIQUE INDEX incident_status_tenant_value_uindex
    ON "core"."incident_status" (tenant_id, value);

CREATE OR REPLACE FUNCTION "core".trigger_incident_status_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_status_updated_at
    BEFORE UPDATE ON "core"."incident_status"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_status_updated_at();