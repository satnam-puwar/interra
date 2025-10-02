import type { Principal } from '@intterra/authz';
import { NotFoundError, ValidationError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Kysely } from 'kysely';
import { sql } from 'kysely';
import { v4 as uuidv4 } from 'uuid';
import type { EventLogDatabase } from '../../infrastructure/database/database';
import type {
  CreateEventLogProcessingRequest,
  EventLogProcessingRecord,
  IEventLogProcessingRepository,
  UpdateEventLogProcessingRequest,
} from '../../domain/repositories/event-log-processing.repo';

export class KyselyEventLogProcessingRepository implements IEventLogProcessingRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async create(
    request: CreateEventLogProcessingRequest,
    _principal: Principal,
    _tenantId: UUID,
  ): Promise<EventLogProcessingRecord> {
    const id = uuidv4();
    const now = new Date();

    const result = await this.db
      .insertInto('event_log.event_log_processing')
      .values({
        id,
        messageId: request.messageId,
        correlationId: request.correlationId,
        tenantId: request.tenantId,
        service: request.service,
        eventType: request.eventType,
        processingStatus: 'pending',
        retryCount: 0,
        maxRetries: request.maxRetries ?? 3,
        errorMessage: null,
        errorDetails: null,
        receivedAt: now,
        startedAt: null,
        completedAt: null,
        nextRetryAt: null,
        createdEventId: null,
        messageSize: request.messageSize,
        processingDurationMs: null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    return KyselyEventLogProcessingRepository.mapToEventLogProcessingRecord(result);
  }

  async findByMessageId(
    messageId: string,
    _principal: Principal,
    tenantId: UUID,
  ): Promise<EventLogProcessingRecord | null> {
    const result = await this.db
      .selectFrom('event_log.event_log_processing')
      .selectAll()
      .where('messageId', '=', messageId)
      .where('tenantId', '=', tenantId.attributes.value)
      .executeTakeFirst();

    return result ? KyselyEventLogProcessingRepository.mapToEventLogProcessingRecord(result) : null;
  }

  async update(
    id: string,
    request: UpdateEventLogProcessingRequest,
    _principal: Principal,
    tenantId: UUID,
  ): Promise<EventLogProcessingRecord> {
    const updateData: Record<string, unknown> = {};

    if (request.processingStatus !== undefined)
      updateData.processingStatus = request.processingStatus;
    if (request.retryCount !== undefined) updateData.retryCount = request.retryCount;
    if (request.errorMessage !== undefined) updateData.errorMessage = request.errorMessage;
    if (request.errorDetails !== undefined) {
      updateData.errorDetails =
        request.errorDetails !== null ? sql`${JSON.stringify(request.errorDetails)}::jsonb` : null;
    }
    if (request.startedAt !== undefined) updateData.startedAt = request.startedAt;
    if (request.completedAt !== undefined) updateData.completedAt = request.completedAt;
    if (request.nextRetryAt !== undefined) updateData.nextRetryAt = request.nextRetryAt;
    if (request.createdEventId !== undefined) updateData.createdEventId = request.createdEventId;
    if (request.processingDurationMs !== undefined)
      updateData.processingDurationMs = request.processingDurationMs;

    if (Object.keys(updateData).length === 0) {
      throw new ValidationError('No fields to update');
    }

    const result = await this.db
      .updateTable('event_log.event_log_processing')
      .set(updateData)
      .where('id', '=', id)
      .where('tenantId', '=', tenantId.attributes.value)
      .returningAll()
      .executeTakeFirst();

    if (!result) {
      throw new NotFoundError(`Event log processing record with ID ${id} not found`);
    }

    return KyselyEventLogProcessingRepository.mapToEventLogProcessingRecord(result);
  }

  async isMessageProcessed(
    messageId: string,
    principal: Principal,
    tenantId: UUID,
  ): Promise<boolean> {
    const record = await this.findByMessageId(messageId, principal, tenantId);
    return (
      record !== null &&
      (record.processingStatus === 'completed' || record.processingStatus === 'abandoned')
    );
  }

  async findReadyForRetry(limit = 100): Promise<EventLogProcessingRecord[]> {
    const now = new Date();

    const results = await this.db
      .selectFrom('event_log.event_log_processing')
      .selectAll()
      .where('processingStatus', '=', 'failed')
      .where(eb => eb('retryCount', '<', eb.ref('maxRetries')))
      .where(eb => eb.or([eb('nextRetryAt', 'is', null), eb('nextRetryAt', '<=', now)]))
      .orderBy('receivedAt', 'asc')
      .limit(limit)
      .execute();

    return results.map(result =>
      KyselyEventLogProcessingRepository.mapToEventLogProcessingRecord(result),
    );
  }

  async cleanupOldRecords(olderThanDays: number): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const result = await this.db
      .deleteFrom('event_log.event_log_processing')
      .where('completedAt', '<', cutoffDate)
      .where('processingStatus', 'in', ['completed', 'abandoned'])
      .executeTakeFirst();

    return Number(result.numDeletedRows ?? 0);
  }

  private static mapToEventLogProcessingRecord(
    row: Record<string, unknown>,
  ): EventLogProcessingRecord {
    return {
      id: row.id as string,
      messageId: row.messageId as string,
      correlationId: row.correlationId as string | null,
      tenantId: row.tenantId as string,
      service: row.service as string,
      eventType: row.eventType as string,
      processingStatus: row.processingStatus as EventLogProcessingRecord['processingStatus'],
      retryCount: row.retryCount as number,
      maxRetries: row.maxRetries as number,
      errorMessage: row.errorMessage as string | null,
      errorDetails: row.errorDetails as Record<string, unknown> | null,
      receivedAt: row.receivedAt as Date,
      startedAt: row.startedAt as Date | null,
      completedAt: row.completedAt as Date | null,
      nextRetryAt: row.nextRetryAt as Date | null,
      createdEventId: row.createdEventId as string | null,
      messageSize: row.messageSize as number | null,
      processingDurationMs: row.processingDurationMs as number | null,
    };
  }
}
