CREATE TABLE IF NOT EXISTS "public_users"."user_notification_settings" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign keys
    user_id UUID NOT NULL REFERENCES "public_users"."users"(id) ON DELETE CASCADE,
    method_id UUID NOT NULL REFERENCES "public_users"."notification_methods"(id) ON DELETE CASCADE,
    trigger_id UUID NOT NULL REFERENCES "public_users"."notification_triggers"(id) ON DELETE CASCADE,
    -- Device ID for push notifications, array of Strings for multiple devices, default can be NULL
    device_ids TEXT[] DEFAULT NULL,
    
    -- Setting status
    enabled BOOLEAN NOT NULL DEFAULT true,

    -- Audit fields (from EntityTable)
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_by UUID NOT NULL,
    updated_by UUID NOT NULL
);

-- Indexes for performance
CREATE INDEX idx_user_notification_settings_user_id ON "public_users"."user_notification_settings"(user_id);
CREATE INDEX idx_user_notification_settings_method_id ON "public_users"."user_notification_settings"(method_id);
CREATE INDEX idx_user_notification_settings_trigger_id ON "public_users"."user_notification_settings"(trigger_id);
CREATE INDEX idx_user_notification_settings_enabled ON "public_users"."user_notification_settings"(enabled);

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION "public_users".trigger_user_notification_settings_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_user_notification_settings_updated_at
    BEFORE UPDATE ON "public_users"."user_notification_settings"
    FOR EACH ROW
    EXECUTE FUNCTION "public_users".trigger_user_notification_settings_updated_at();
