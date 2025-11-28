-- Delivery audit logs with deduplication
CREATE TABLE notification.notification_delivery_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payload_id TEXT NOT NULL UNIQUE, -- Deduplication key
  user_id UUID NOT NULL REFERENCES notification.users(id) ON DELETE CASCADE,
  channel VARCHAR(50) NOT NULL, -- 'EMAIL', 'SMS', 'PUSH'
  recipient TEXT NOT NULL,
  status VARCHAR(20) DEFAULT 'PENDING', -- 'PENDING', 'SENT', 'FAILED'
  provider_response JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  delivered_at TIMESTAMP
);

CREATE INDEX idx_delivery_logs_payload ON notification.notification_delivery_logs(payload_id);
CREATE INDEX idx_delivery_logs_user ON notification.notification_delivery_logs(user_id);
CREATE INDEX idx_delivery_logs_status ON notification.notification_delivery_logs(status) WHERE status = 'PENDING';
