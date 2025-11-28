import type { ColumnType, Generated } from 'kysely';

export interface PushNotificationDevicesTable {
  id: Generated<string>;
  userId: string;
  deviceId: string;
  deviceToken: string;
  platform: string;
  isActive: boolean;
  registeredAt: ColumnType<Date, never, never>;
}
