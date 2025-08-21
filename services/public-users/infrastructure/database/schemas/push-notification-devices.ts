import type { EntityTable } from './entity-table';
import type { Generated } from 'kysely';

// PushNotificationDevicesTable: Represents the schema for the "push_notification_devices" table in the database.
// Extends the base EntityTable schema to include user-device registration for push notifications.
export interface PushNotificationDevicesTable extends EntityTable {
  userId: string; // uuid [ref: > public_users.id, not null]
  settingId: string; // uuid [ref: > public_user_notification_settings.id, not null]
  deviceId: string; // text [not null] - unique identifier for the device
  plateform: string; // text [not null] - platform of the device (e.g., 'android', 'ios')
  enabled: Generated<boolean>; // Indicates whether push notifications are active for this device [default: true]
  registeredAt: Generated<Date>; // Timestamp when the device was registered [default: now()]
}
