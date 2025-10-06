CREATE TABLE IF NOT EXISTS "core"."cause_of_fire" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    value TEXT NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_cause_of_fire_tenant_id ON "core"."cause_of_fire" (tenant_id);
CREATE INDEX idx_cause_of_fire_value ON "core"."cause_of_fire" (value);
CREATE INDEX idx_cause_of_fire_active ON "core"."cause_of_fire" (active);
CREATE INDEX idx_cause_of_fire_created_by ON "core"."cause_of_fire" (created_by);
CREATE INDEX idx_cause_of_fire_updated_by ON "core"."cause_of_fire" (updated_by);
CREATE INDEX idx_cause_of_fire_created_at ON "core"."cause_of_fire" (created_at);
CREATE INDEX idx_cause_of_fire_updated_at ON "core"."cause_of_fire" (updated_at);
CREATE INDEX idx_cause_of_fire_deleted_at ON "core"."cause_of_fire" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_cause_of_fire_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_cause_of_fire_updated_at
    BEFORE UPDATE ON "core"."cause_of_fire"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_cause_of_fire_updated_at();