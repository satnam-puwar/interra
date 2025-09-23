CREATE TABLE IF NOT EXISTS "incident"."incident_status" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    "value" TEXT NOT NULL,
    active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_status_tenant_id ON "incident"."incident_status" (tenant_id);
CREATE INDEX idx_incident_status_value ON "incident"."incident_status" ("value");
CREATE INDEX idx_incident_status_active ON "incident"."incident_status" (active);
CREATE INDEX idx_incident_status_created_at ON "incident"."incident_status" (created_at);
CREATE INDEX idx_incident_status_deleted_at ON "incident"."incident_status" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_status_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_status_updated_at
    BEFORE UPDATE ON "incident"."incident_status"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_status_updated_at();