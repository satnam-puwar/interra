import type { ColumnType, Generated } from 'kysely';

export interface NotificationDeliveryLogsTable {
  id: Generated<string>;
  payloadId: string;
  userId: string;
  channel: string;
  recipient: string;
  status: string;
  providerResponse: ColumnType<unknown> | null; // JSONB
  createdAt: ColumnType<Date, never, never>;
  deliveredAt: Date | null;
}
