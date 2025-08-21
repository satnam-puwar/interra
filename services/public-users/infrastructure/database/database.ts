import type { UsersTable } from './schemas/users-table';

import type { MigrationsTable } from './schemas/migrations-table';
import type { PoliciesTable } from './schemas/policies-table';
import type { OtpsTable } from './schemas/otps-table';
import type { NotificationMethodsTable } from './schemas/notification-methods-table';
import type { NotificationTriggersTable } from './schemas/notification_triggers-table';
import type { UserNotificationSettingsTable } from './schemas/users-notification-settings-table';
import type { PushNotificationDevicesTable } from './schemas/push-notification-devices';

export interface PublicUsersDB {
  'public_users.users': UsersTable;
  'public_users.otps': OtpsTable; // Add the otps table
  'public_users.policies': PoliciesTable;
<<<<<<< HEAD
  'public_users.notification_methods': NotificationMethodsTable;
  'public_users.notification_triggers': NotificationTriggersTable;
  'public_users.user_notification_settings': UserNotificationSettingsTable;
  'public_users.push_notification_devices': PushNotificationDevicesTable;
  'migrations': MigrationsTable;
=======
  migrations: MigrationsTable;
>>>>>>> feb92b76ad57ffe251f269c994937c21250f515a
}

// This tells Kysely about all tables in our database
