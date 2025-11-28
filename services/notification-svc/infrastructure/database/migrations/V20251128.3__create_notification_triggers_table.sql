-- Lookup table for notification event triggers
CREATE TABLE notification.notification_triggers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trigger_name VARCHAR(100) UNIQUE NOT NULL, -- 'INCIDENT_CREATED', 'INCIDENT_UPDATED', etc.
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);
