CREATE TABLE IF NOT EXISTS "core"."agencies" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_agencies_tenant_id ON "core"."agencies" (tenant_id);
CREATE INDEX idx_agencies_name ON "core"."agencies" (name);
CREATE INDEX idx_agencies_created_by ON "core"."agencies" (created_by);
CREATE INDEX idx_agencies_updated_by ON "core"."agencies" (updated_by);
CREATE INDEX idx_agencies_created_at ON "core"."agencies" (created_at);
CREATE INDEX idx_agencies_updated_at ON "core"."agencies" (updated_at);
CREATE INDEX idx_agencies_deleted_at ON "core"."agencies" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_agencies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_agencies_updated_at
    BEFORE UPDATE ON "core"."agencies"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_agencies_updated_at();