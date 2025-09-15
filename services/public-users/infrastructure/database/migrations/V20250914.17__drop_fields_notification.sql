ALTER TABLE "public_users"."user_notification_settings"
	DROP COLUMN IF EXISTS created_by,
	DROP COLUMN IF EXISTS updated_by;

ALTER TABLE "public_users"."push_notification_devices"
	DROP COLUMN IF EXISTS created_by,
	DROP COLUMN IF EXISTS updated_by;
