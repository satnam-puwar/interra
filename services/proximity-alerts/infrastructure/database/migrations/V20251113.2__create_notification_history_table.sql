-- Create notification_history table for tracking notification delivery
-- This table stores history of notifications that have been delivered

DROP TABLE IF EXISTS proximity.notification_history CASCADE;

CREATE TABLE proximity.notification_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    incident_id UUID NOT NULL,
    delivered_at TIMESTAMPTZ NOT NULL,
    provider VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
    error_message TEXT,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_notification_history_user_id ON proximity.notification_history(user_id);
CREATE INDEX IF NOT EXISTS idx_notification_history_incident_id ON proximity.notification_history(incident_id);
CREATE INDEX IF NOT EXISTS idx_notification_history_user_incident ON proximity.notification_history(user_id, incident_id);

-- Add foreign key constraint
ALTER TABLE proximity.notification_history 
ADD CONSTRAINT fk_notification_history_incident_id 
FOREIGN KEY (incident_id) REFERENCES proximity.incidents(incident_id) ON DELETE CASCADE;

-- Add comments for documentation
COMMENT ON TABLE proximity.notification_history IS 'Stores history of delivered notifications';
COMMENT ON COLUMN proximity.notification_history.delivered_at IS 'Timestamp when notification was delivered';
COMMENT ON COLUMN proximity.notification_history.provider IS 'Notification provider used (e.g., push, email, sms)';
COMMENT ON COLUMN proximity.notification_history.status IS 'Delivery status: SUCCESS or FAILED';

