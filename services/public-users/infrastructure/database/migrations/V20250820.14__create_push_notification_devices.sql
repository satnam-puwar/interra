CREATE TABLE IF NOT EXISTS "public_users"."push_notification_devices" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign keys
    user_id UUID NOT NULL REFERENCES "public_users"."users"(id) ON DELETE CASCADE,
    setting_id UUID NOT NULL REFERENCES "public_users"."user_notification_settings"(id) ON DELETE CASCADE,

    -- Device information
    device_id TEXT NOT NULL,
    platform TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT true,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Audit fields (similar to EntityTable)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL
);

-- Prevent duplicate device registrations
ALTER TABLE "public_users"."push_notification_devices" 
ADD CONSTRAINT unique_user_device 
UNIQUE (user_id, device_id);

-- Indexes for performance
CREATE INDEX idx_push_notification_devices_user_id 
    ON "public_users"."push_notification_devices"(user_id);

CREATE INDEX idx_push_notification_devices_setting_id 
    ON "public_users"."push_notification_devices"(setting_id);

CREATE INDEX idx_push_notification_devices_device_id 
    ON "public_users"."push_notification_devices"(device_id);

CREATE INDEX idx_push_notification_devices_enabled 
    ON "public_users"."push_notification_devices"(enabled);

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION "public_users".trigger_push_notification_devices_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_push_notification_devices_updated_at
    BEFORE UPDATE ON "public_users"."push_notification_devices"
    FOR EACH ROW
    EXECUTE FUNCTION "public_users".trigger_push_notification_devices_updated_at();
