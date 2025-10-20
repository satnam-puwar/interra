CREATE TABLE IF NOT EXISTS "core"."evacuation_order_types" (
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

CREATE INDEX idx_evacuation_order_types_tenant_id ON "core"."evacuation_order_types" (tenant_id);
CREATE INDEX idx_evacuation_order_types_value ON "core"."evacuation_order_types" (value);
CREATE INDEX idx_evacuation_order_types_active ON "core"."evacuation_order_types" (active);
CREATE INDEX idx_evacuation_order_types_created_by ON "core"."evacuation_order_types" (created_by);
CREATE INDEX idx_evacuation_order_types_updated_by ON "core"."evacuation_order_types" (updated_by);
CREATE INDEX idx_evacuation_order_types_created_at ON "core"."evacuation_order_types" (created_at);
CREATE INDEX idx_evacuation_order_types_updated_at ON "core"."evacuation_order_types" (updated_at);
CREATE INDEX idx_evacuation_order_types_deleted_at ON "core"."evacuation_order_types" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_evacuation_order_types_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_evacuation_order_types_updated_at
    BEFORE UPDATE ON "core"."evacuation_order_types"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_evacuation_order_types_updated_at();