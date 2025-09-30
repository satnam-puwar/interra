CREATE TABLE IF NOT EXISTS "core"."incident_radio_channels" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    incident_id UUID NOT NULL REFERENCES "core"."incidents"(id),
    radio_channel_id UUID NOT NULL REFERENCES "core"."radio_channels"(id),
    active BOOLEAN DEFAULT TRUE,
    deleted BOOLEAN DEFAULT FALSE,
    is_public BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL
);

CREATE INDEX idx_incident_radio_channels_tenant_id ON "core"."incident_radio_channels" (tenant_id);
CREATE INDEX idx_incident_radio_channels_incident_id ON "core"."incident_radio_channels" (incident_id);
CREATE INDEX idx_incident_radio_channels_radio_channel_id ON "core"."incident_radio_channels" (radio_channel_id);
CREATE INDEX idx_incident_radio_channels_active ON "core"."incident_radio_channels" (active);
CREATE INDEX idx_incident_radio_channels_deleted ON "core"."incident_radio_channels" (deleted);
CREATE INDEX idx_incident_radio_channels_is_public ON "core"."incident_radio_channels" (is_public);
CREATE INDEX idx_incident_radio_channels_created_by ON "core"."incident_radio_channels" (created_by);
CREATE INDEX idx_incident_radio_channels_updated_by ON "core"."incident_radio_channels" (updated_by);
CREATE INDEX idx_incident_radio_channels_created_at ON "core"."incident_radio_channels" (created_at);
CREATE INDEX idx_incident_radio_channels_updated_at ON "core"."incident_radio_channels" (updated_at);

CREATE OR REPLACE FUNCTION "core".trigger_incident_radio_channels_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_incident_radio_channels_updated_at
    BEFORE UPDATE ON "core"."incident_radio_channels"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_incident_radio_channels_updated_at();