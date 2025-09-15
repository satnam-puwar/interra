ALTER TABLE "public_users"."user_notification_settings"
RENAME COLUMN method TO method_id;

-- 1) Pre-clean orphans so FK creation succeeds
UPDATE "public_users"."user_notification_settings" s
SET method_id = NULL
WHERE method_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM "public_users"."notification_methods" m WHERE m.id = s.method_id
  );

-- 2) Add FK without immediate validation to reduce lock duration
ALTER TABLE "public_users"."user_notification_settings"
  ADD CONSTRAINT fk_notifications_method
  FOREIGN KEY (method_id)
    REFERENCES "public_users"."notification_methods"(id)
  ON DELETE CASCADE
  NOT VALID;

-- 3) Validate separately (lightweight share lock)
ALTER TABLE "public_users"."user_notification_settings"
  VALIDATE CONSTRAINT fk_notifications_method;