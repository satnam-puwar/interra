import type { NotificationJob } from './jobs';

export interface NotificationJobEvent {
  jobId: string;
  userId: string;
  incidentId: string;
  status: NotificationJob['status'];
  eventType: 'notification.job.created' | 'notification.job.updated';
  occurredAt: string;
  metadata?: Record<string, unknown>;
}
