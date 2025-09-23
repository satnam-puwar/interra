CREATE TABLE IF NOT EXISTS "incident"."incident_type" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    "value" TEXT NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_type_tenant_id ON "incident"."incident_type" (tenant_id);
CREATE INDEX idx_incident_type_value ON "incident"."incident_type" ("value");
CREATE INDEX idx_incident_type_active ON "incident"."incident_type" (active);
CREATE INDEX idx_incident_type_created_at ON "incident"."incident_type" (created_at);
CREATE INDEX idx_incident_type_deleted_at ON "incident"."incident_type" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_type_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_type_updated_at
    BEFORE UPDATE ON "incident"."incident_type"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_type_updated_at();