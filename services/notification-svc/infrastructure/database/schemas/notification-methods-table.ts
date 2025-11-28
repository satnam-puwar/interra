import type { ColumnType, Generated } from 'kysely';

export interface NotificationMethodsTable {
  id: Generated<string>;
  methodName: string;
  isActive: boolean;
  createdAt: ColumnType<Date, never, never>;
}
