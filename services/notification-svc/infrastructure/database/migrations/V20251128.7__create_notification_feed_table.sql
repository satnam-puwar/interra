-- In-app notification feed
CREATE TABLE notification.notification_feed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES notification.users(id) ON DELETE CASCADE,
  event_type VARCHAR(100) NOT NULL,
  category VARCHAR(100) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  priority VARCHAR(20) DEFAULT 'MEDIUM', -- 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
  read_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'
);

CREATE INDEX idx_notification_feed_user ON notification.notification_feed(user_id, created_at DESC);
CREATE INDEX idx_notification_feed_unread ON notification.notification_feed(user_id, read_at) WHERE read_at IS NULL;
