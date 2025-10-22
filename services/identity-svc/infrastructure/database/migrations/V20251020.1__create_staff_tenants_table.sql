CREATE TABLE IF NOT EXISTS "identity"."staff_tenants" (
    id UUID DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES "identity"."users"(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_staff_tenants_user_tenant UNIQUE (user_id, tenant_id),
    PRIMARY KEY (id)
);

CREATE INDEX idx_staff_tenants_user_id ON "identity"."staff_tenants" (user_id);
CREATE INDEX idx_staff_tenants_tenant_id ON "identity"."staff_tenants" (tenant_id);
CREATE INDEX idx_staff_tenants_created_by ON "identity"."staff_tenants" (created_by);
CREATE INDEX idx_staff_tenants_updated_by ON "identity"."staff_tenants" (updated_by);
CREATE INDEX idx_staff_tenants_created_at ON "identity"."staff_tenants" (created_at);
CREATE INDEX idx_staff_tenants_updated_at ON "identity"."staff_tenants" (updated_at);

CREATE OR REPLACE FUNCTION "identity".trigger_staff_tenants_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_staff_tenants_updated_at
    BEFORE UPDATE ON "identity"."staff_tenants"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_staff_tenants_updated_at();