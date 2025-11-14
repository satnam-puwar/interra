export interface NotificationJob {
  id: string;
  userId: string;
  incidentId: string;
  shardId?: number; // Optional - will be computed by repository if not provided
  status: 'PENDING' | 'PROCESSING' | 'DONE' | 'FAILED';
  createdAt: string;
  updatedAt: string;
  errorMessage?: string;
  retryCount?: number;
  metadata?: Record<string, unknown>;
  _etag?: string;
}

export interface NotificationHistory {
  id: string;
  userId: string;
  incidentId: string;
  deliveredAt: string;
  provider: string;
  status: 'SUCCESS' | 'FAILED';
  errorMessage?: string;
  metadata?: Record<string, unknown>;
}
