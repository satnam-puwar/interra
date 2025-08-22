import type { UUID } from '@intterra/shared-domain/value-objects';

// NotificationMethodsTable: Represents the schema for the "notification-methods" table in the database.
export interface NotificationMethodsTable {
  id: UUID;
  name: string; // Method name, e.g., "email", "sms", "push"
}
