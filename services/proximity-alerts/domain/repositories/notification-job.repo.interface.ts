import type { NotificationJob } from '@domain/types/jobs';

export interface INotificationJobRepository {
  create(job: NotificationJob): Promise<void>;
  createIdempotent(job: NotificationJob): Promise<NotificationJob | null>;
  getById(id: string): Promise<NotificationJob | null>;
  getByShard(shardId: number, status: NotificationJob['status'], limit: number): Promise<NotificationJob[]>;
  updateStatus(jobId: string, status: NotificationJob['status'], errorMessage?: string): Promise<void>;
  exists(userId: string, incidentId: string): Promise<boolean>;
}
