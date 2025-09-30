CREATE TABLE IF NOT EXISTS "core"."radio_channels" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    agency_id UUID NOT NULL,
    value TEXT NOT NULL,
    description TEXT,
    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by UUID NOT NULL,
    deleted_at TIMESTAMPTZ
);

CREATE INDEX idx_radio_channels_tenant_id ON "core"."radio_channels" (tenant_id);
CREATE INDEX idx_radio_channels_agency_id ON "core"."radio_channels" (agency_id);
CREATE INDEX idx_radio_channels_value ON "core"."radio_channels" (value);
CREATE INDEX idx_radio_channels_active ON "core"."radio_channels" (active);
CREATE INDEX idx_radio_channels_created_by ON "core"."radio_channels" (created_by);
CREATE INDEX idx_radio_channels_updated_by ON "core"."radio_channels" (updated_by);
CREATE INDEX idx_radio_channels_created_at ON "core"."radio_channels" (created_at);
CREATE INDEX idx_radio_channels_updated_at ON "core"."radio_channels" (updated_at);
CREATE INDEX idx_radio_channels_deleted_at ON "core"."radio_channels" (deleted_at);

CREATE OR REPLACE FUNCTION "core".trigger_radio_channels_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_radio_channels_updated_at
    BEFORE UPDATE ON "core"."radio_channels"
    FOR EACH ROW
    EXECUTE FUNCTION "core".trigger_radio_channels_updated_at();