import { CosmosClient } from '@azure/cosmos';
import type { NotificationJob, NotificationHistory } from '../types/jobs.js';

/**
 * Safely parses a string to a positive finite integer with validation and fallback.
 * @param value - The string value to parse
 * @param defaultValue - The default value to return if parsing fails
 * @param paramName - The parameter name for error logging
 * @returns A positive finite integer or the default value
 */
function parseSafePositiveInt(value: string | undefined, defaultValue: number, paramName: string): number {
  if (!value) {
    return defaultValue;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return defaultValue;
  }

  const parsed = parseInt(trimmed, 10);
  
  if (!Number.isFinite(parsed) || parsed < 0) {
    console.warn(`Invalid ${paramName} value: "${value}". Using default: ${defaultValue}`);
    return defaultValue;
  }

  return parsed;
}

export class CosmosService {
  private _client: CosmosClient;
  private _database: any;
  private _jobsContainer: any;
  private _historyContainer: any;

  constructor() {
    this._client = new CosmosClient({
      endpoint: process.env.COSMOS_ENDPOINT!,
      key: process.env.COSMOS_KEY!,
      connectionPolicy: {
        requestTimeout: parseSafePositiveInt(process.env.COSMOS_REQUEST_TIMEOUT_MS, 10000, 'COSMOS_REQUEST_TIMEOUT_MS'),
        retryOptions: {
          maxRetryAttemptCount: 3,
          maxWaitTimeInSeconds: parseSafePositiveInt(process.env.COSMOS_MAX_WAIT_TIME_SEC, 30, 'COSMOS_MAX_WAIT_TIME_SEC'),
        },
      },
    });

    this._database = this._client.database(process.env.COSMOS_DB ?? 'prox');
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
    } catch (error: any) {
      if (error.code === 409) {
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
    } catch (error: any) {
      if (error.code === 404) {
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

    if (errorMessage) {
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
        'SELECT * FROM c WHERE c.userId = @userId AND c.incidentId = @incidentId AND c.status IN (\'PENDING\', \'PROCESSING\')',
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

  async healthCheck(): Promise<void> {
    await this._database.read();
  }
}
