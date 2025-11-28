import type { ColumnType, Generated } from 'kysely';

export interface UserNotificationSettingsTable {
  id: Generated<string>;
  userId: string;
  enabledMethods: ColumnType<unknown>; // JSONB
  enabledTriggers: ColumnType<unknown>; // JSONB
  createdAt: ColumnType<Date, never, never>;
  updatedAt: ColumnType<Date, Date, Date>;
}
