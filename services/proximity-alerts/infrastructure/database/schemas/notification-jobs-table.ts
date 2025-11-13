import type { Generated } from 'kysely';

export interface NotificationJobsTable {
  id: Generated<string>;
  userId: string;
  incidentId: string;
  shardId: number;
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
  version: Generated<number>;
  errorMessage: string | null;
  retryCount: number | null;
  metadata: Record<string, unknown> | null;
}
