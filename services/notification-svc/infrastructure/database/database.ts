import type { NotificationMethodsTable } from './schemas/notification-methods-table';
import type { NotificationTriggersTable } from './schemas/notification-triggers-table';
import type { UsersTable } from './schemas/users-table';
import type { PushNotificationDevicesTable } from './schemas/push-notification-devices-table';
import type { UserNotificationSettingsTable } from './schemas/user-notification-settings-table';
import type { NotificationFeedTable } from './schemas/notification-feed-table';
import type { NotificationDeliveryLogsTable } from './schemas/notification-delivery-logs-table';

export interface NotificationDatabase {
  'notification.notification_methods': NotificationMethodsTable;
  'notification.notification_triggers': NotificationTriggersTable;
  'notification.users': UsersTable;
  'notification.push_notification_devices': PushNotificationDevicesTable;
  'notification.user_notification_settings': UserNotificationSettingsTable;
  'notification.notification_feed': NotificationFeedTable;
  'notification.notification_delivery_logs': NotificationDeliveryLogsTable;
}
