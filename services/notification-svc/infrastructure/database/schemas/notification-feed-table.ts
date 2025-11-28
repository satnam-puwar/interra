import type { ColumnType, Generated } from 'kysely';

export interface NotificationFeedTable {
  id: Generated<string>;
  userId: string;
  eventType: string;
  category: string;
  title: string;
  message: string;
  priority: string;
  readAt: Date | null;
  createdAt: ColumnType<Date, never, never>;
  metadata: ColumnType<unknown>; // JSONB
}
