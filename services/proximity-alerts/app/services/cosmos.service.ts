import { CosmosClient } from '@azure/cosmos';
import { ExternalServiceError } from '@intterra/errors';
import type { ICosmosService } from '@domain/interfaces';
import type { NotificationHistory, NotificationJob } from '@domain/types';
import { isCosmosError, isThroughputLimitError } from '@domain/types';
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  base: { service: 'cosmos' },
});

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
        if (isCosmosError(e) && isThroughputLimitError(e)) {
          logger.warn(
            'Cosmos auto-provision skipped due to account throughput limit (1028). Please create the database/containers manually or increase quota.',
          );
          return;
        }
        throw new ExternalServiceError('Cosmos auto-provision failed', { cause: e });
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
        'SELECT TOP @limit * FROM c WHERE c.shardId = @shardId AND c.status = @status ORDER BY c.createdAt',
      parameters: [
        { name: '@shardId', value: shardId },
        { name: '@status', value: status },
        { name: '@limit', value: limit },
      ],
    };

    const { resources } = await this._jobsContainer.items
      .query(query, { partitionKey: shardId, maxItemCount: limit })
      .fetchNext();
    return resources;
  }

  async updateJobStatus(
    jobId: string,
    status: NotificationJob['status'],
    errorMessage?: string,
  ): Promise<void> {
    await this._ready;
    const job = await this.getJobById(jobId);
    if (!job) return;
    // Exclude _etag from document body (Cosmos DB manages it automatically)
    const { _etag: etag, ...jobWithoutEtag } = job;
    const updated: NotificationJob = {
      ...jobWithoutEtag,
      status,
      updatedAt: new Date().toISOString(),
    };
    if (errorMessage != null && errorMessage !== '') {
      updated.errorMessage = errorMessage;
    }
    // Use partition key shardId when replacing with optimistic concurrency via ETag
    // @azure/cosmos v4 supports ifMatch but TypeScript types may not reflect this
    const replaceOptions: { ifMatch: string } | undefined =
      etag != null && etag !== '' ? { ifMatch: etag } : undefined;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Cosmos DB runtime supports ifMatch, but types don't
    await this._jobsContainer.item(jobId, job.shardId).replace(updated, replaceOptions as any);
  }

  async createHistory(history: NotificationHistory): Promise<void> {
    await this._ready;
    await this._historyContainer.items.create(history);
  }

  async getHistory(userId: string, incidentId: string): Promise<NotificationHistory | null> {
    await this._ready;
    const query = {
      query: 'SELECT TOP 1 * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId',
      parameters: [
        { name: '@userId', value: userId },
        { name: '@incidentId', value: incidentId },
      ],
    };

    const { resources } = await this._historyContainer.items
      .query(query, { partitionKey: userId, maxItemCount: 1 })
      .fetchNext();
    return resources.length > 0 ? resources[0] : null;
  }

  async historyExists(userId: string, incidentId: string): Promise<boolean> {
    await this._ready;
    const history = await this.getHistory(userId, incidentId);
    return history !== null;
  }

  async jobExists(userId: string, incidentId: string): Promise<boolean> {
    await this._ready;
    // Compute partition key (shardId) using same logic as enqueueNotification
    const rawShardEnv = Number(process.env.COSMOS_JOB_SHARDS);
    const shards = Number.isFinite(rawShardEnv) && rawShardEnv > 0 ? Math.floor(rawShardEnv) : 10;
    const shardKey = `${userId}:${incidentId}`;
    const hash = CosmosService.hashToInt32(shardKey);
    const shardId = ((hash % shards) + shards) % shards; // ensure [0, shards-1]

    const query = {
      query:
        "SELECT TOP 1 c.id FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId AND c.status IN ('PENDING', 'PROCESSING')",
      parameters: [
        { name: '@userId', value: userId },
        { name: '@incidentId', value: incidentId },
      ],
    };

    const { resources } = await this._jobsContainer.items
      .query(query, { partitionKey: shardId, maxItemCount: 1 })
      .fetchNext();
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

      logger.info({ dbId }, 'Cosmos DB connected');
      // Mirror to console for tests
      console.log('Cosmos DB connected', { dbId });
    } catch (e) {
      logger.warn({ error: e }, 'Cosmos DB database read failed');
      console.warn('Cosmos DB database read failed', {});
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
        logger.info({ container: c.name }, 'Cosmos container present');
        console.log('Cosmos container present', { container: c.name });
      } else {
        logger.warn({ container: c.name, error: c.err }, 'Cosmos container missing or unreadable');
        console.warn('Cosmos container missing or unreadable', { container: c.name, error: {} });
      }
    }
  }
}
