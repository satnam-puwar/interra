-- Seed notification methods
INSERT INTO notification.notification_methods (method_name) VALUES
  ('EMAIL'),
  ('SMS'),
  ('PUSH')
ON CONFLICT (method_name) DO NOTHING;

-- Seed notification triggers
INSERT INTO notification.notification_triggers (trigger_name) VALUES
  ('INCIDENT_CREATED'),
  ('INCIDENT_UPDATED'),
  ('INCIDENT_ASSIGNED'),
  ('SYSTEM_ALERT')
ON CONFLICT (trigger_name) DO NOTHING;
