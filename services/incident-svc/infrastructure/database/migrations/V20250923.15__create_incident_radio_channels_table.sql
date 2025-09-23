CREATE TABLE IF NOT EXISTS "incident"."incident_radio_channels" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    incident_id UUID NOT NULL REFERENCES "incident"."incidents"(id) ON DELETE CASCADE,
    radio_channel_id UUID NOT NULL REFERENCES "incident"."radio_channels"(id),
    active BOOLEAN DEFAULT TRUE,
    deleted BOOLEAN DEFAULT FALSE,
    is_public BOOLEAN DEFAULT FALSE
);

CREATE INDEX idx_incident_radio_channels_tenant_id ON "incident"."incident_radio_channels" (tenant_id);
CREATE INDEX idx_incident_radio_channels_incident_id ON "incident"."incident_radio_channels" (incident_id);
CREATE INDEX idx_incident_radio_channels_radio_channel_id ON "incident"."incident_radio_channels" (radio_channel_id);
CREATE INDEX idx_incident_radio_channels_active ON "incident"."incident_radio_channels" (active);
CREATE INDEX idx_incident_radio_channels_created_at ON "incident"."incident_radio_channels" (created_at);

CREATE OR REPLACE FUNCTION "incident".trigger_incident_radio_channels_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_radio_channels_updated_at
    BEFORE UPDATE ON "incident"."incident_radio_channels"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_incident_radio_channels_updated_at();