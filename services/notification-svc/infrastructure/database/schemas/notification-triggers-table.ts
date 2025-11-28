import type { ColumnType, Generated } from 'kysely';

export interface NotificationTriggersTable {
  id: Generated<string>;
  triggerName: string;
  isActive: boolean;
  createdAt: ColumnType<Date, never, never>;
}
