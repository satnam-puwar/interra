CREATE TABLE IF NOT EXISTS "incident"."assigned_resource_types" (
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

CREATE INDEX idx_assigned_resource_types_tenant_id ON "incident"."assigned_resource_types" (tenant_id);
CREATE INDEX idx_assigned_resource_types_value ON "incident"."assigned_resource_types" ("value");
CREATE INDEX idx_assigned_resource_types_active ON "incident"."assigned_resource_types" (active);
CREATE INDEX idx_assigned_resource_types_created_at ON "incident"."assigned_resource_types" (created_at);
CREATE INDEX idx_assigned_resource_types_deleted_at ON "incident"."assigned_resource_types" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_assigned_resource_types_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_assigned_resource_types_updated_at
    BEFORE UPDATE ON "incident"."assigned_resource_types"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_assigned_resource_types_updated_at();