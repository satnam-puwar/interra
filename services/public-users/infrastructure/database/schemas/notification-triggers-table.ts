import type { UUID } from '@intterra/shared-domain/value-objects';

// NotificationTriggersTable: Represents the schema for the "notification_triggers" table in the database.
export interface NotificationTriggersTable {
  id: UUID;
  name: string; // text [unique, not null, note: 'new_message, system_alert, etc']
}
