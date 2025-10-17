import type { UUID } from '@intterra/shared-domain/value-objects';

export interface NotificationJob {
  id: UUID;
  userId: UUID;
  incidentId: UUID;
  shardId: number;
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';
  createdAt: string;
  updatedAt: string;
  errorMessage?: string;
  retryCount?: number;
  metadata?: Record<string, unknown>;
}

export interface NotificationHistory {
  id: UUID;
  userId: UUID;
  incidentId: UUID;
  deliveredAt: string;
  provider: string;
  status: 'SUCCESS' | 'FAILED';
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}
