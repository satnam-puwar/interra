CREATE TABLE IF NOT EXISTS "identity"."agencies" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES "identity"."tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID NOT NULL,
    modified_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    modified_by UUID NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    active boolean DEFAULT true,
    deleted boolean DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_agencies_tenant_id ON "identity"."agencies" ("tenant_id");

CREATE OR REPLACE FUNCTION "identity".trigger_agencies_modified_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.modified_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_agencies_modified_at
BEFORE UPDATE ON "identity"."agencies"
FOR EACH ROW
EXECUTE FUNCTION "identity".trigger_agencies_modified_at();