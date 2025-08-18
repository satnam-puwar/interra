import type { UsersTable } from './schemas/users-table';

import type { MigrationsTable } from './schemas/migrations-table';
import type { PoliciesTable } from './schemas/policies-table';
import type { OtpsTable } from './schemas/otps-table';
import { NotificationMethodsTable } from './schemas/notification-methods-table';
import { NotificationTriggersTable } from './schemas/notification_triggers-table';
import { UserNotificationSettingsTable } from './schemas/users-notification-settings-table';

export interface PublicUsersDB {
  'public_users.users': UsersTable;
  'public_users.otps': OtpsTable; // Add the otps table
  'public_users.policies': PoliciesTable;
  'public_users.notification_methods': NotificationMethodsTable;
  'public_users.notification_triggers': NotificationTriggersTable;
  'public_users.user_notification_settings': UserNotificationSettingsTable;
  'migrations': MigrationsTable;
}

// This tells Kysely about all tables in our database