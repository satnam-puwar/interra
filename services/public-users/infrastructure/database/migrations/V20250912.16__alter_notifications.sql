-- DROP INDEX idx_notifications_method;

-- change field name and type to reference notification_methods table

ALTER TABLE "public_users"."notifications"
RENAME COLUMN method TO method_id;

ALTER TABLE "public_users"."notifications"
ALTER COLUMN method_id TYPE UUID USING method_id::UUID;

ALTER TABLE "public_users"."notifications"
  ADD CONSTRAINT fk_notifications_method
  FOREIGN KEY (method_id)
    REFERENCES "public_users"."notification_methods"(id)
  ON DELETE CASCADE
  NOT VALID;

ALTER TABLE "public_users"."notifications"
  VALIDATE CONSTRAINT fk_notifications_method;

  --- add foreign key to push_notification_devices table

ALTER TABLE "public_users"."notifications"
ALTER COLUMN device_id TYPE UUID USING device_id::UUID;

ALTER TABLE "public_users"."notifications"
  ADD CONSTRAINT fk_notifications_device
  FOREIGN KEY (device_id)
    REFERENCES "public_users"."push_notification_devices"(id)
  ON DELETE SET NULL
  NOT VALID;

ALTER TABLE "public_users"."notifications"
  VALIDATE CONSTRAINT fk_notifications_device;
  