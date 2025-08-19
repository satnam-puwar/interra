import type { EntityTable } from "./entity-table";
import type { Generated } from "kysely";

// UserNotificationSettingsTable: Represents the schema for the "user_notification_settings" table in the database.
// Extends the base EntityTable schema to include user-specific-notification-settings fields.
export interface UserNotificationSettingsTable extends EntityTable {
  userId: string, // uuid [ref: > public_users.id, not null]
  methodId: string, //uuid [ref: > public_notification_methods.id, not null]
  triggerId: string, // uuid [ref: > public_notification_triggers.id, not null]
  deviceIds: string[] | null, // Array of device IDs, can be null
  enabled: Generated<boolean>; // Indicates whether the setting is active, generated automatically. // [default: true]
}