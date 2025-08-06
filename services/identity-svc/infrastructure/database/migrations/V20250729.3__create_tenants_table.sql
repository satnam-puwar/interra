CREATE TABLE IF NOT EXISTS "identity"."tenants" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    contact_email TEXT,
    contact_number TEXT,
    "address" TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_tenants_name ON "identity"."tenants" (name);
CREATE INDEX idx_tenants_is_active ON "identity"."tenants" (is_active);
CREATE INDEX idx_tenants_created_by ON "identity"."tenants" (created_by);
CREATE INDEX idx_tenants_updated_by ON "identity"."tenants" (updated_by);
CREATE INDEX idx_tenants_created_at ON "identity"."tenants" (created_at);
CREATE INDEX idx_tenants_updated_at ON "identity"."tenants" (updated_at);

CREATE OR REPLACE FUNCTION "identity".trigger_tenants_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_tenants_updated_at
    BEFORE UPDATE ON "identity"."tenants"
    FOR EACH ROW
    EXECUTE FUNCTION "identity".trigger_tenants_updated_at();
