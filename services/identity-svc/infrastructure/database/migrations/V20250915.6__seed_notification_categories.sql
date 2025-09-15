INSERT INTO notification_categories (id, code, name, severity, description, default_email_enabled, default_sms_enabled, default_in_app_enabled, sort_order)
VALUES
  (gen_random_uuid(), 'SYSTEM_ALERTS', 'System Alerts', 'HIGH', 'Critical platform events', TRUE, TRUE, TRUE, 10),
  (gen_random_uuid(), 'INCIDENT_UPDATES', 'Incident Updates', 'HIGH', 'Operational incident changes', TRUE, TRUE, TRUE, 20),
  (gen_random_uuid(), 'SECURITY_ALERTS', 'Security Alerts', 'HIGH', 'Security-related notifications', TRUE, FALSE, TRUE, 30),
  (gen_random_uuid(), 'TASK_ASSIGNMENTS', 'Task Assignments', 'MEDIUM', 'Tasks assigned to you', TRUE, FALSE, TRUE, 40),
  (gen_random_uuid(), 'WORKSPACE_UPDATES', 'Workspace Updates', 'MEDIUM', 'Workspace content changes', TRUE, FALSE, TRUE, 50),
  (gen_random_uuid(), 'MAINTENANCE_NOTICES', 'Maintenance Notices', 'LOW', 'Planned downtime & maintenance', TRUE, FALSE, TRUE, 60);