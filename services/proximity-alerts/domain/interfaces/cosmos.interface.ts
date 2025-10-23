import type { NotificationHistory, NotificationJob } from '@domain/types/jobs';

export interface ICosmosService {
  createJob(job: NotificationJob): Promise<void>;
  createJobIdempotent(job: NotificationJob): Promise<NotificationJob | null>;
  getJobById(id: string): Promise<NotificationJob | null>;
  getJobsByShard(
    shardId: number,
    status: NotificationJob['status'],
    limit: number,
  ): Promise<NotificationJob[]>;
  updateJobStatus(
    jobId: string,
    status: NotificationJob['status'],
    errorMessage?: string,
  ): Promise<void>;
  createHistory(history: NotificationHistory): Promise<void>;
  getHistory(userId: string, incidentId: string): Promise<NotificationHistory | null>;
  historyExists(userId: string, incidentId: string): Promise<boolean>;
  jobExists(userId: string, incidentId: string): Promise<boolean>;
  shouldEnqueue(userId: string, incidentId: string): Promise<boolean>;
  enqueueNotification(userId: string, incidentId: string, notificationType: string): Promise<void>;
  healthCheck(): Promise<void>;
  verifyInfrastructure(): Promise<void>;
}
