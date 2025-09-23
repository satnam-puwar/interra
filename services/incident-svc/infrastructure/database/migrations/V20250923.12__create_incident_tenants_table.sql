CREATE TABLE IF NOT EXISTS "incident"."incident_tenants" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID NOT NULL REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_tenants_tenant_id ON "incident"."incident_tenants" (tenant_id);
CREATE INDEX idx_incident_tenants_incident_id ON "incident"."incident_tenants" (incident_id);
CREATE INDEX idx_incident_tenants_created_at ON "incident"."incident_tenants" (created_at);
CREATE INDEX idx_incident_tenants_deleted_at ON "incident"."incident_tenants" (deleted_at);
CREATE UNIQUE INDEX idx_incident_tenants_unique ON "incident"."incident_tenants" (incident_id, tenant_id) WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION "incident".trigger_incident_tenants_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_tenants_updated_at
    BEFORE UPDATE ON "incident"."incident_tenants"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_tenants_updated_at();