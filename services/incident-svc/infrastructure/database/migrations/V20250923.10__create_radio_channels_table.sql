CREATE TABLE IF NOT EXISTS "incident"."radio_channels" (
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

CREATE INDEX idx_radio_channels_tenant_id ON "incident"."radio_channels" (tenant_id);
CREATE INDEX idx_radio_channels_value ON "incident"."radio_channels" ("value");
CREATE INDEX idx_radio_channels_active ON "incident"."radio_channels" (active);
CREATE INDEX idx_radio_channels_created_at ON "incident"."radio_channels" (created_at);
CREATE INDEX idx_radio_channels_deleted_at ON "incident"."radio_channels" (deleted_at);

CREATE OR REPLACE FUNCTION "incident".trigger_radio_channels_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_radio_channels_updated_at
    BEFORE UPDATE ON "incident"."radio_channels"
    FOR EACH ROW
    EXECUTE FUNCTION "incident".trigger_radio_channels_updated_at();