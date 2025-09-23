CREATE TABLE IF NOT EXISTS "incident"."cause_of_fire" (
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

CREATE INDEX idx_cause_of_fire_tenant_id ON "incident"."cause_of_fire" (tenant_id);
CREATE INDEX idx_cause_of_fire_value ON "incident"."cause_of_fire" ("value");
CREATE INDEX idx_cause_of_fire_active ON "incident"."cause_of_fire" (active);
CREATE INDEX idx_cause_of_fire_created_at ON "incident"."cause_of_fire" (created_at);
CREATE INDEX idx_cause_of_fire_deleted_at ON "incident"."cause_of_fire" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_cause_of_fire_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_cause_of_fire_updated_at
    BEFORE UPDATE ON "incident"."cause_of_fire"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_cause_of_fire_updated_at();