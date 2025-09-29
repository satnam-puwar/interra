CREATE TABLE IF NOT EXISTS "public_app"."incident_post_types" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    value TEXT NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_post_types_tenant_id ON "public_app"."incident_post_types" (tenant_id);
CREATE INDEX idx_incident_post_types_value ON "public_app"."incident_post_types" (value);
CREATE INDEX idx_incident_post_types_active ON "public_app"."incident_post_types" (active);
CREATE INDEX idx_incident_post_types_created_by ON "public_app"."incident_post_types" (created_by);
CREATE INDEX idx_incident_post_types_updated_by ON "public_app"."incident_post_types" (updated_by);
CREATE INDEX idx_incident_post_types_created_at ON "public_app"."incident_post_types" (created_at);
CREATE INDEX idx_incident_post_types_updated_at ON "public_app"."incident_post_types" (updated_at);
CREATE INDEX idx_incident_post_types_deleted_at ON "public_app"."incident_post_types" (deleted_at);

CREATE OR REPLACE FUNCTION "public_app".trigger_incident_post_types_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_post_types_updated_at
    BEFORE UPDATE ON "public_app"."incident_post_types"
    FOR EACH ROW
    EXECUTE FUNCTION "public_app".trigger_incident_post_types_updated_at();