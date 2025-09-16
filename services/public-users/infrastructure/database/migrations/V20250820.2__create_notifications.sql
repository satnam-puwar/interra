CREATE TABLE IF NOT EXISTS "public_users"."notifications" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign keys
    user_id UUID NOT NULL REFERENCES "public_users"."users"(id) ON DELETE CASCADE,

    -- Notification details
    title TEXT,
    body TEXT,
    method_id UUID NOT NULL REFERENCES "public_users"."notification_methods"(id) ON DELETE CASCADE,
    is_read BOOLEAN NOT NULL DEFAULT false,
    read_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    -- Delivery context
    device_id UUID NULL REFERENCES "public_users"."push_notification_devices"(id) ON DELETE SET NULL,
    email TEXT,
    phone_number TEXT
);

-- Indexes for performance
CREATE INDEX idx_notifications_user_id 
    ON "public_users"."notifications"(user_id);

CREATE INDEX idx_notifications_is_read 
    ON "public_users"."notifications"(is_read);
