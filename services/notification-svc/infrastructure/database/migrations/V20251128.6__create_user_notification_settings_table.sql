-- User notification preferences
CREATE TABLE notification.user_notification_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES notification.users(id) ON DELETE CASCADE,
  enabled_methods JSONB DEFAULT '[]', -- Array of method IDs
  enabled_triggers JSONB DEFAULT '[]', -- Array of trigger IDs
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id)
);

CREATE INDEX idx_user_settings_user ON notification.user_notification_settings(user_id);
