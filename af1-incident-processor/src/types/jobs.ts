/**
 * Job-related type definitions for the incident processing service
 * 
 * Note: All timestamp fields use Date objects for consistency with database types.
 * When interfacing with external APIs that use ISO string timestamps, 
 * convert using new Date(isoString) or date.toISOString() as needed.
 */

export interface NotificationJob {
  id: string;
  userId: string;
  incidentId: string;
  shardId: number;
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';
  createdAt: Date;
  updatedAt: Date;
  errorMessage?: string;
  retryCount?: number;
  metadata?: Record<string, unknown>;
}

export interface NotificationHistory {
  id: string;
  userId: string;
  incidentId: string;
  deliveredAt: Date;
  provider: string;
  status: 'SUCCESS' | 'FAILED';
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}
