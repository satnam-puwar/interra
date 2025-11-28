-- Lookup table for notification delivery methods
CREATE TABLE notification.notification_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  method_name VARCHAR(50) UNIQUE NOT NULL, -- 'EMAIL', 'SMS', 'PUSH'
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW()
);
