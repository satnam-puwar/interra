import type { INotificationJobRepository } from '@domain/repositories';
import type { NotificationJob } from '@domain/types/jobs';
import type { ProximityDatabase } from '@infrastructure/database';
import { getEnvironment } from '@infrastructure/config/environment';
import type { Kysely, Selectable, Insertable } from 'kysely';

export class PgNotificationJobRepository implements INotificationJobRepository {
  constructor(private readonly _client: Kysely<ProximityDatabase>) {}

  async create(job: NotificationJob): Promise<void> {
    const ensured = PgNotificationJobRepository.ensureShard(job);
    // id, createdAt, updatedAt, and version are generated automatically by the database
    // Kysely's Insertable type requires all fields including Generated ones, but at runtime
    // Kysely accepts objects without Generated fields. This assertion is safe because we're
    // omitting only database-generated fields that Kysely will handle automatically.
    await this._client
      .insertInto('proximity.notification_jobs')
      .values({
        userId: ensured.userId,
        incidentId: ensured.incidentId,
        shardId: ensured.shardId!,
        status: ensured.status,
        errorMessage: ensured.errorMessage ?? null,
        retryCount: ensured.retryCount ?? null,
        metadata: ensured.metadata ?? null,
      } as unknown as Insertable<ProximityDatabase['proximity.notification_jobs']>)
      .returningAll()
      .execute();
  }

  async createIdempotent(job: NotificationJob): Promise<NotificationJob | null> {
    const ensured = PgNotificationJobRepository.ensureShard(job);
    // Check if job already exists (idempotency check by userId/incidentId/status)
    const existing = await this._client
      .selectFrom('proximity.notification_jobs')
      .where('userId', '=', ensured.userId)
      .where('incidentId', '=', ensured.incidentId)
      .where('status', 'in', ['PENDING', 'PROCESSING'])
      .selectAll()
      .limit(1)
      .executeTakeFirst();
    if (existing) {
      return PgNotificationJobRepository.mapToNotificationJob(existing);
    }
    try {
      await this.create(ensured);
      // Get the created job by userId/incidentId/status
      const created = await this._client
        .selectFrom('proximity.notification_jobs')
        .where('userId', '=', ensured.userId)
        .where('incidentId', '=', ensured.incidentId)
        .where('status', '=', ensured.status)
        .selectAll()
        .orderBy('createdAt', 'desc')
        .limit(1)
        .executeTakeFirst();
      return created != null ? PgNotificationJobRepository.mapToNotificationJob(created) : null;
    } catch (error: unknown) {
      // Check if it's a unique constraint violation (PostgreSQL error code 23505)
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error.code === '23505' || error.code === 23505)
      ) {
        // Find existing job by userId/incidentId/status
        const existingAfterError = await this._client
          .selectFrom('proximity.notification_jobs')
          .where('userId', '=', ensured.userId)
          .where('incidentId', '=', ensured.incidentId)
          .where('status', 'in', ['PENDING', 'PROCESSING'])
          .selectAll()
          .orderBy('createdAt', 'desc')
          .limit(1)
          .executeTakeFirst();
        return existingAfterError != null ? PgNotificationJobRepository.mapToNotificationJob(existingAfterError) : null;
      }
      throw error;
    }
  }

  async getById(id: string): Promise<NotificationJob | null> {
    const row = await this._client
      .selectFrom('proximity.notification_jobs')
      .where('id', '=', id)
      .selectAll()
      .executeTakeFirst();
    return row != null ? PgNotificationJobRepository.mapToNotificationJob(row) : null;
  }

  async getByShard(shardId: number, status: NotificationJob['status'], limit: number): Promise<NotificationJob[]> {
    const rows = await this._client
      .selectFrom('proximity.notification_jobs')
      .where('shardId', '=', shardId)
      .where('status', '=', status)
      .selectAll()
      .orderBy('createdAt', 'asc')
      .limit(limit)
      .execute();
    return rows.map(PgNotificationJobRepository.mapToNotificationJob);
  }

  async updateStatus(jobId: string, status: NotificationJob['status'], errorMessage?: string | null): Promise<void> {
    // Get current version from database
    const current = await this._client
      .selectFrom('proximity.notification_jobs')
      .select(['version'])
      .where('id', '=', jobId)
      .executeTakeFirst();

    if (!current) return;

    const updateData: {
      status: NotificationJob['status'];
      updatedAt: Date;
      version: number;
      errorMessage?: string | null;
    } = {
      status,
      updatedAt: new Date(),
      version: current.version + 1,
    };

    // Allow explicit null to clear the error message.
    // Undefined or empty string -> no change.
    if (errorMessage === null) {
      updateData.errorMessage = null;
    } else if (typeof errorMessage === 'string') {
      const trimmed = errorMessage.trim();
      if (trimmed.length > 0) {
        updateData.errorMessage = trimmed;
      }
    }

    // Use optimistic concurrency: increment version and check it matches
    const result = await this._client
      .updateTable('proximity.notification_jobs')
      .set(updateData)
      .where('id', '=', jobId)
      .where('version', '=', current.version)
      .execute();
    const result = await this._client
      .updateTable('proximity.notification_jobs')
      .set(updateData)
      .where('id', '=', jobId)
      .where('version', '=', current.version)
      .execute();

    // If no rows were updated, version mismatch occurred (concurrent modification)
    if (result[0]?.numUpdatedRows === 0n) {
      throw new Error(`Concurrent modification detected for job ${jobId}. Version mismatch.`);
    }
  }

  async exists(userId: string, incidentId: string): Promise<boolean> {
    const result = await this._client
      .selectFrom('proximity.notification_jobs')
      .select('id')
      .where('userId', '=', userId)
      .where('incidentId', '=', incidentId)
      .where('status', 'in', ['PENDING', 'PROCESSING'])
      .limit(1)
      .executeTakeFirst();
    return result != null;
  }

  private static ensureShard(job: NotificationJob): NotificationJob {
    if (typeof job.shardId === 'number' && job.shardId >= 0) return job;
    const shardId = PgNotificationJobRepository.computeShard(`${job.userId}:${job.incidentId}`);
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

  private static mapToNotificationJob(
    row: Selectable<ProximityDatabase['proximity.notification_jobs']>,
  ): NotificationJob {
    const job: NotificationJob = {
      id: row.id,
      userId: row.userId,
      incidentId: row.incidentId,
      shardId: row.shardId,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };

    // Add optional fields if present
    if (row.errorMessage != null) {
      job.errorMessage = row.errorMessage;
    }
    if (row.retryCount != null) {
      job.retryCount = row.retryCount;
    }
    if (row.metadata != null) {
      job.metadata = row.metadata;
    }

    return job;
  }
}
