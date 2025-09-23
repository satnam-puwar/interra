CREATE TABLE IF NOT EXISTS "incident"."incident_evacuation_orders_details" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    "type" UUID REFERENCES "incident"."evacuation_order_types"(id),
    description TEXT,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_incident_evacuation_orders_details_tenant_id ON "incident"."incident_evacuation_orders_details" (tenant_id);
CREATE INDEX idx_incident_evacuation_orders_details_incident_id ON "incident"."incident_evacuation_orders_details" (incident_id);
CREATE INDEX idx_incident_evacuation_orders_details_type ON "incident"."incident_evacuation_orders_details" ("type");
CREATE INDEX idx_incident_evacuation_orders_details_created_at ON "incident"."incident_evacuation_orders_details" (created_at);
CREATE INDEX idx_incident_evacuation_orders_details_deleted_at ON "incident"."incident_evacuation_orders_details" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_evacuation_orders_details_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_evacuation_orders_details_updated_at
    BEFORE UPDATE ON "incident"."incident_evacuation_orders_details"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_evacuation_orders_details_updated_at();