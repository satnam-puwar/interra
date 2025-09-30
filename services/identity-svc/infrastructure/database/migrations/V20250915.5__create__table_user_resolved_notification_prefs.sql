-- Resolved preferences (computed)
CREATE OR REPLACE VIEW "identity"."user_resolved_notification_prefs" AS
SELECT
  c.id AS category_id,
  c.code,
  c.name,
  c.severity,
  u.user_id,
  -- Email
  CASE
    WHEN u.email_enabled IS FALSE THEN FALSE
    ELSE COALESCE(p.email_override, c.default_email_enabled)
  END AS email_enabled,
  -- SMS
  CASE
    WHEN u.sms_enabled IS FALSE OR u.phone_verified IS FALSE THEN FALSE
    ELSE COALESCE(p.sms_override, c.default_sms_enabled)
  END AS sms_enabled,
  -- In-App
  CASE
    WHEN u.in_app_enabled IS FALSE THEN FALSE
    ELSE COALESCE(p.in_app_override, c.default_in_app_enabled)
  END AS in_app_enabled
FROM "identity"."notification_categories" c
CROSS JOIN "identity"."user_notification_global_prefs" u
LEFT JOIN "identity"."user_notification_category_prefs" p
  ON p.user_id = u.user_id AND p.category_id = c.id
WHERE c.is_active = TRUE;