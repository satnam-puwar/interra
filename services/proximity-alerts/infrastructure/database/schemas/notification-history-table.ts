import type { Generated } from 'kysely';

export interface NotificationHistoryTable {
  id: Generated<string>;
  userId: string;
  incidentId: string;
  deliveredAt: Date;
  provider: string;
  status: 'SUCCESS' | 'FAILED';
  errorMessage: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Generated<Date>;
}
