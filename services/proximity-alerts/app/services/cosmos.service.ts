import { CosmosClient } from '@azure/cosmos';
import type { NotificationJob, NotificationHistory } from '../../types/jobs.js';

export class CosmosService {
  private readonly _client: CosmosClient;
  private readonly _database: ReturnType<CosmosClient['database']>;
  private readonly _jobsContainer: ReturnType<ReturnType<CosmosClient['database']>['container']>;
  private readonly _historyContainer: ReturnType<ReturnType<CosmosClient['database']>['container']>;

  constructor(
    endpoint: string,
    key: string,
    databaseName: string = 'prox',
    requestTimeoutMs: number = 10000,
    maxWaitTimeSec: number = 30,
  ) {
    this._client = new CosmosClient({
      endpoint,
      key,
      connectionPolicy: {
        requestTimeout: requestTimeoutMs,
        retryOptions: {
          maxRetryAttemptCount: 3,
          maxWaitTimeInSeconds: maxWaitTimeSec,
        },
      },
    });

    this._database = this._client.database(databaseName);
    this._jobsContainer = this._database.container('notification_jobs');
    this._historyContainer = this._database.container('notification_history');
  }

  async createJob(job: NotificationJob): Promise<void> {
    await this._jobsContainer.items.create(job);
  }

  async createJobIdempotent(job: NotificationJob): Promise<NotificationJob | null> {
    try {
      await this._jobsContainer.items.create(job);
      return job;
    } catch (error: unknown) {
      const err = error as { code?: number };
      if (err.code === 409) {
        // Job already exists, return existing job
        const existingJob = await this.getJobById(job.id);
        return existingJob;
      }
      throw error;
    }
  }

  async getJobById(id: string): Promise<NotificationJob | null> {
    try {
      const { resource } = await this._jobsContainer.item(id).read();
      return resource;
    } catch (error: unknown) {
      const err = error as { code?: number };
      if (err.code === 404) {
        return null;
      }
      throw error;
    }
  }

  async getJobsByShard(shardId: number, status: string, limit: number): Promise<NotificationJob[]> {
    const query = {
      query:
        'SELECT * FROM c WHERE c.shardId = @shardId AND c.status = @status ORDER BY c.createdAt',
      parameters: [
        { name: '@shardId', value: shardId },
        { name: '@status', value: status },
      ],
    };

    const { resources } = await this._jobsContainer.items.query(query).fetchNext();
    return resources.slice(0, limit);
  }

  async updateJobStatus(jobId: string, status: string, errorMessage?: string): Promise<void> {
    const job = await this._jobsContainer.item(jobId).read();
    job.resource.status = status;
    job.resource.updatedAt = new Date().toISOString();

    if (errorMessage != null && errorMessage !== '') {
      job.resource.errorMessage = errorMessage;
    }

    await this._jobsContainer.item(jobId).replace(job.resource);
  }

  async createHistory(history: NotificationHistory): Promise<void> {
    await this._historyContainer.items.create(history);
  }

  async getHistory(userId: string, incidentId: string): Promise<NotificationHistory | null> {
    const query = {
      query: 'SELECT * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId',
      parameters: [
        { name: '@userId', value: userId },
        { name: '@incidentId', value: incidentId },
      ],
    };

    const { resources } = await this._historyContainer.items.query(query).fetchNext();
    return resources.length > 0 ? resources[0] : null;
  }

  async historyExists(userId: string, incidentId: string): Promise<boolean> {
    const history = await this.getHistory(userId, incidentId);
    return history !== null;
  }

  async jobExists(userId: string, incidentId: string): Promise<boolean> {
    const query = {
      query:
        "SELECT * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId AND c.status IN ('PENDING', 'PROCESSING')",
      parameters: [
        { name: '@userId', value: userId },
        { name: '@incidentId', value: incidentId },
      ],
    };

    const { resources } = await this._jobsContainer.items.query(query).fetchNext();
    return resources.length > 0;
  }

  async shouldEnqueue(userId: string, incidentId: string): Promise<boolean> {
    const [historyExists, jobExists] = await Promise.all([
      this.historyExists(userId, incidentId),
      this.jobExists(userId, incidentId),
    ]);

    return !historyExists && !jobExists;
  }

  async enqueueNotification(
    userId: string, 
    incidentId: string, 
    notificationType: string
  ): Promise<void> {
    const job: NotificationJob = {
      id: `${userId}-${incidentId}-${Date.now()}`,
      userId,
      incidentId,
      status: 'PENDING',
      shardId: Math.floor(Math.random() * 10), // Simple sharding
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: {
        notificationType,
      },
    };

    await this.createJobIdempotent(job);
  }

  async healthCheck(): Promise<void> {
    await this._database.read();
  }
}
