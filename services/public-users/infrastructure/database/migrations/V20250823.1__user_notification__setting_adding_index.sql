ALTER TABLE "public_users"."user_notification_settings"
ADD CONSTRAINT uq_user_notification_settings_user_method_trigger
  UNIQUE(user_id, method_id, trigger_id);