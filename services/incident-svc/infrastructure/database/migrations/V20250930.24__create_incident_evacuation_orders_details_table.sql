CREATE TABLE IF NOT EXISTS "core"."incident_evacuation_orders_details" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID,
    type UUID REFERENCES "core"."evacuation_order_types"(id),
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_evacuation_orders_details_tenant_id ON "core"."incident_evacuation_orders_details" (tenant_id);
CREATE INDEX idx_incident_evacuation_orders_details_incident_id ON "core"."incident_evacuation_orders_details" (incident_id);
CREATE INDEX idx_incident_evacuation_orders_details_type ON "core"."incident_evacuation_orders_details" (type);
CREATE INDEX idx_incident_evacuation_orders_details_created_by ON "core"."incident_evacuation_orders_details" (created_by);
CREATE INDEX idx_incident_evacuation_orders_details_updated_by ON "core"."incident_evacuation_orders_details" (updated_by);
CREATE INDEX idx_incident_evacuation_orders_details_created_at ON "core"."incident_evacuation_orders_details" (created_at);
CREATE INDEX idx_incident_evacuation_orders_details_updated_at ON "core"."incident_evacuation_orders_details" (updated_at);
CREATE INDEX idx_incident_evacuation_orders_details_deleted_at ON "core"."incident_evacuation_orders_details" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_incident_evacuation_orders_details_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_evacuation_orders_details_updated_at
    BEFORE UPDATE ON "core"."incident_evacuation_orders_details"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_evacuation_orders_details_updated_at();