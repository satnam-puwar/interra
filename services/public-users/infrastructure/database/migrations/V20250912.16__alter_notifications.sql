ALTER TABLE "public_users"."user_notification_settings"
  ADD CONSTRAINT fk_notifications_method
  FOREIGN KEY (method_id)
    REFERENCES "public_users"."notification_methods"(id)
    ON DELETE SET NULL;