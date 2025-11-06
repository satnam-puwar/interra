import type { INotificationJobRepository } from '@domain/repositories';
import type { NotificationJob } from '@domain/types/jobs';
import type { CosmosService } from '@infrastructure/services/cosmos.service';
import { getEnvironment } from '@infrastructure/config/environment';

export class CosmosNotificationJobRepository implements INotificationJobRepository {
  constructor(private readonly cosmos: CosmosService) {}

  async create(job: NotificationJob): Promise<void> {
    const db = this.cosmos.getDatabase();
    const ensured = CosmosNotificationJobRepository.ensureShard(job);
    await db.container<NotificationJob>('notification_jobs').create(ensured);
  }

  async createIdempotent(job: NotificationJob): Promise<NotificationJob | null> {
    const ensured = CosmosNotificationJobRepository.ensureShard(job);
    try {
      await this.create(ensured);
      return ensured;
    } catch (error: unknown) {
      const err = error as { code?: number };
      if (err.code === 409) {
        return await this.getById(ensured.id);
      }
      throw error;
    }
  }

  async getById(id: string): Promise<NotificationJob | null> {
    const db = this.cosmos.getDatabase();
    const { resources } = await db.container<NotificationJob>('notification_jobs').query({
      query: 'SELECT * FROM c WHERE c.id = @id',
      parameters: [{ name: '@id', value: id }],
    });
    return resources.length > 0 ? (resources[0] as NotificationJob) : null;
  }

  async getByShard(shardId: number, status: NotificationJob['status'], limit: number): Promise<NotificationJob[]> {
    const db = this.cosmos.getDatabase();
    const { resources } = await db.container<NotificationJob>('notification_jobs').query({
      query: 'SELECT TOP @limit * FROM c WHERE c.shardId = @shardId AND c.status = @status ORDER BY c.createdAt',
      parameters: [
        { name: '@shardId', value: shardId },
        { name: '@status', value: status },
        { name: '@limit', value: limit },
      ],
      maxItemCount: limit,
    });
    return resources as NotificationJob[];
  }

  async updateStatus(jobId: string, status: NotificationJob['status'], errorMessage?: string): Promise<void> {
    const job = await this.getById(jobId);
    if (!job) return;
    const jobWithoutEtag: NotificationJob = { ...(job as NotificationJob) };
    delete (jobWithoutEtag as unknown as { _etag?: string })._etag;
    const updated: NotificationJob = {
      ...jobWithoutEtag,
      status,
      updatedAt: new Date().toISOString(),
    };
    if (errorMessage != null && errorMessage !== '') {
      (updated as unknown as { errorMessage?: string }).errorMessage = errorMessage;
    }
    const db = this.cosmos.getDatabase();
    await db.container<NotificationJob>('notification_jobs').replace(jobId, updated, job.shardId);
  }

  async exists(userId: string, incidentId: string): Promise<boolean> {
    const db = this.cosmos.getDatabase();
    const { resources } = await db.container<NotificationJob>('notification_jobs').query({
      query:
        "SELECT TOP 1 c.id FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId AND c.status IN ('PENDING', 'PROCESSING')",
      parameters: [
        { name: '@userId', value: userId },
        { name: '@incidentId', value: incidentId },
      ],
      maxItemCount: 1,
    });
    return (resources?.length ?? 0) > 0;
  }

  private static ensureShard(job: NotificationJob): NotificationJob {
    if (typeof job.shardId === 'number' && job.shardId >= 0) return job;
    const shardId = CosmosNotificationJobRepository.computeShard(`${job.userId}:${job.incidentId}`);
    return { ...job, shardId };
  }

  private static computeShard(key: string): number {
    const shards = getEnvironment().cosmosJobShards;
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = (hash << 5) - hash + key.charCodeAt(i);
      hash |= 0;
    }
    return ((hash % shards) + shards) % shards;
  }
}
