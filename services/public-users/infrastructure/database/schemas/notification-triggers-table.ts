// NotificationTriggersTable: Represents the schema for the "notification_triggers" table in the database.
export interface NotificationTriggersTable {
  id: string; // uuid [pk]
  name: string; // text [unique, not null, note: 'new_message, system_alert, etc']
}
