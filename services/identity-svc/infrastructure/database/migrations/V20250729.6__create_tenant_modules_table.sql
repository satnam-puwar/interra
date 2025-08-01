CREATE TABLE IF NOT EXISTS "identity"."tenant_modules" (
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"(id) ON DELETE CASCADE,
    module_id UUID NOT NULL REFERENCES "identity"."modules"(id) ON DELETE CASCADE,
    is_active BOOLEAN NOT NULL,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_tenant_module_tenant_id_module_id ON "identity"."tenant_modules" (tenant_id, module_id);
CREATE INDEX idx_tenant_module_created_by ON "identity"."tenant_modules" (created_by);
CREATE INDEX idx_tenant_module_updated_by ON "identity"."tenant_modules" (updated_by);
CREATE INDEX idx_tenant_module_created_at ON "identity"."tenant_modules" (created_at);
CREATE INDEX idx_tenant_module_updated_at ON "identity"."tenant_modules" (updated_at);

CREATE OR REPLACE FUNCTION "identity".trigger_tenant_modules_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_tenant_modules_updated_at
    BEFORE UPDATE ON "identity"."tenant_modules"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_tenant_modules_updated_at();
