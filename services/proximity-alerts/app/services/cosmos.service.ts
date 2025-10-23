import { CosmosClient } from '@azure/cosmos';
import { ExternalServiceError } from '@intterra/errors';
import type { ICosmosService } from '@domain/interfaces';
import type { NotificationHistory, NotificationJob } from '@domain/types';

export class CosmosService implements ICosmosService {
  private readonly _database: ReturnType<CosmosClient['database']>;
  private readonly _jobsContainer: ReturnType<ReturnType<CosmosClient['database']>['container']>;
  private readonly _historyContainer: ReturnType<ReturnType<CosmosClient['database']>['container']>;
  private readonly _ready: Promise<void>;

  // Deterministic 32-bit hash for sharding keys
  private static hashToInt32(input: string): number {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
      hash = (hash << 5) - hash + input.charCodeAt(i);
      hash |= 0; // Convert to 32-bit integer
    }
    return hash;
  }

  constructor(
    endpoint: string,
    key: string,
    databaseName: string = 'cosnodb-pub',
    requestTimeoutMs: number = 10000,
    maxWaitTimeSec: number = 30,
  ) {
    const client = new CosmosClient({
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

    // Ensure database and containers exist (idempotent), capture readiness
    const database = client.database(databaseName);
    this._database = database;
    const autoProvision = (process.env.COSMOS_AUTO_PROVISION ?? 'true') === 'true';
    this._ready = (async (): Promise<void> => {
      if (!autoProvision) return;
      try {
        await client.databases.createIfNotExists({ id: databaseName });
        // Jobs: partition by shardId to efficiently pull jobs by shard
        await database.containers.createIfNotExists({
          id: 'notification_jobs',
          partitionKey: { paths: ['/shardId'] },
        });
        // History: partition by userId for per-user history queries
        await database.containers.createIfNotExists({
          id: 'notification_history',
          partitionKey: { paths: ['/userId'] },
        });
      } catch (e: unknown) {
        // If hitting account RU throughput limits (substatus 1028), log and proceed.
        const err = e as {
          code?: number;
          substatus?: number | string;
          headers?: Record<string, unknown>;
        };
        const sub =
          (err.substatus as number | string | undefined) ??
          (err.headers as Record<string, unknown> | undefined)?.['x-ms-substatus'];
        if (err.code === 400 && (sub === 1028 || sub === '1028')) {
          console.warn(
            'Cosmos auto-provision skipped due to account throughput limit (1028). Please create the database/containers manually or increase quota.',
          );
          return;
        }
        throw new ExternalServiceError('Cosmos auto-provision failed', { cause: err });
      }
    })();

    this._jobsContainer = this._database.container('notification_jobs');
    this._historyContainer = this._database.container('notification_history');
  }

  async createJob(job: NotificationJob): Promise<void> {
    await this._ready;
    await this._jobsContainer.items.create(job);
  }

  async createJobIdempotent(job: NotificationJob): Promise<NotificationJob | null> {
    await this._ready;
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
      throw new ExternalServiceError('Failed to create notification job', { cause: error });
    }
  }

  async getJobById(id: string): Promise<NotificationJob | null> {
    await this._ready;
    const query = {
      query: 'SELECT * FROM c WHERE c.id = @id',
      parameters: [{ name: '@id', value: id }],
    };
    const { resources } = await this._jobsContainer.items.query(query).fetchNext();
    return resources.length > 0 ? (resources[0] as NotificationJob) : null;
  }

  async getJobsByShard(
    shardId: number,
    status: NotificationJob['status'],
    limit: number,
  ): Promise<NotificationJob[]> {
    await this._ready;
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

  async updateJobStatus(
    jobId: string,
    status: NotificationJob['status'],
    errorMessage?: string,
  ): Promise<void> {
    await this._ready;
    const job = await this.getJobById(jobId);
    if (!job) return;
    const updated: NotificationJob = {
      ...job,
      status,
      updatedAt: new Date().toISOString(),
    };
    if (errorMessage != null && errorMessage !== '') {
      updated.errorMessage = errorMessage;
    }
    // Use partition key shardId when replacing
    await this._jobsContainer.item(jobId, job.shardId).replace(updated);
  }

  async createHistory(history: NotificationHistory): Promise<void> {
    await this._ready;
    await this._historyContainer.items.create(history);
  }

  async getHistory(userId: string, incidentId: string): Promise<NotificationHistory | null> {
    await this._ready;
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
    await this._ready;
    const history = await this.getHistory(userId, incidentId);
    return history !== null;
  }

  async jobExists(userId: string, incidentId: string): Promise<boolean> {
    await this._ready;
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
    await this._ready;
    const [historyExists, jobExists] = await Promise.all([
      this.historyExists(userId, incidentId),
      this.jobExists(userId, incidentId),
    ]);

    return !historyExists && !jobExists;
  }

  async enqueueNotification(
    userId: string,
    incidentId: string,
    notificationType: string,
  ): Promise<void> {
    await this._ready;
    // Determine shard count safely with a sane fallback
    const rawShardEnv = Number(process.env.COSMOS_JOB_SHARDS);
    const shards = Number.isFinite(rawShardEnv) && rawShardEnv > 0 ? Math.floor(rawShardEnv) : 10;
    // Derive a deterministic shardId from a stable key
    const shardKey = `${userId}:${incidentId}`;
    const hash = CosmosService.hashToInt32(shardKey);
    const shardId = ((hash % shards) + shards) % shards; // ensure [0, shards-1]
    const job: NotificationJob = {
      id: `${userId}-${incidentId}-${Date.now()}`,
      userId,
      incidentId,
      status: 'PENDING',
      shardId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: {
        notificationType,
      },
    };

    await this.createJobIdempotent(job);
  }

  async healthCheck(): Promise<void> {
    await this._ready;
    await this._database.read();
  }

  async verifyInfrastructure(): Promise<void> {
    await this._ready;
    try {
      const dbRead = await this._database.read();
      const resUnknown: unknown = dbRead?.resource;
      const dbId =
        resUnknown !== null &&
        resUnknown !== undefined &&
        typeof (resUnknown as { id?: unknown }).id === 'string'
          ? ((resUnknown as { id: string }).id as string)
          : 'unknown';

      console.log(`Cosmos DB connected. Database: ${dbId}`);
    } catch (e) {
      console.warn('Cosmos DB database read failed:', e);
      return;
    }

    const checks: Array<{ name: string; ok: boolean; err?: unknown }> = [];
    for (const name of ['notification_jobs', 'notification_history']) {
      try {
        await this._database.container(name).read();
        checks.push({ name, ok: true });
      } catch (e) {
        checks.push({ name, ok: false, err: e });
      }
    }

    for (const c of checks) {
      if (c.ok) {
        console.log(`Cosmos container present: ${c.name}`);
      } else {
        console.warn(`Cosmos container missing or unreadable: ${c.name}`);
      }
    }
  }
}
