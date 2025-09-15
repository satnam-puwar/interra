// NotificationMethodsTable: Represents the schema for the "notification-methods" table in the database.
export interface NotificationMethodsTable {
  id: string; // uuid [pk]
  name: string; // Method name, e.g., "email", "sms", "push"
}
