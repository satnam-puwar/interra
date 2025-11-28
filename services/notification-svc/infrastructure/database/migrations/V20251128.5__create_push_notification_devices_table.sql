-- Device tokens for push notifications
CREATE TABLE notification.push_notification_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES notification.users(id) ON DELETE CASCADE,
  device_token TEXT NOT NULL,
  platform VARCHAR(20) NOT NULL, -- 'iOS', 'Android'
  is_active BOOLEAN DEFAULT true,
  registered_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, device_token)
);

CREATE INDEX idx_push_devices_user ON notification.push_notification_devices(user_id);
