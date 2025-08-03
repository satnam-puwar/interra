CREATE TABLE IF NOT EXISTS "identity"."groups" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,   
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_groups_tenant_id ON "identity"."groups" (tenant_id);
CREATE INDEX idx_groups_name ON "identity"."groups" (LOWER(name));
CREATE INDEX idx_groups_description ON "identity"."groups" (LOWER(description));
CREATE INDEX idx_groups_is_active ON "identity"."groups" (is_active);
CREATE INDEX idx_groups_created_by ON "identity"."groups" (created_by);
CREATE INDEX idx_groups_updated_by ON "identity"."groups" (updated_by);

CREATE OR REPLACE FUNCTION "identity".trigger_groups_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_groups_updated_at
    BEFORE UPDATE ON "identity"."groups"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_groups_updated_at();