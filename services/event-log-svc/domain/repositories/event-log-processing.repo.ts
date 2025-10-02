import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface EventLogProcessingRecord {
  id: string;
  messageId: string;
  correlationId: string | null;
  tenantId: string;
  service: string;
  eventType: string;
  processingStatus: 'pending' | 'processing' | 'completed' | 'failed' | 'abandoned';
  retryCount: number;
  maxRetries: number;
  errorMessage: string | null;
  errorDetails: Record<string, unknown> | null;
  receivedAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  nextRetryAt: Date | null;
  createdEventId: string | null;
  messageSize: number | null;
  processingDurationMs: number | null;
}

export interface CreateEventLogProcessingRequest {
  messageId: string;
  correlationId: string | null;
  tenantId: string;
  service: string;
  eventType: string;
  maxRetries?: number;
  messageSize?: number | null;
}

export interface UpdateEventLogProcessingRequest {
  processingStatus?: 'pending' | 'processing' | 'completed' | 'failed' | 'abandoned';
  retryCount?: number;
  errorMessage?: string | null;
  errorDetails?: Record<string, unknown> | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
  nextRetryAt?: Date | null;
  createdEventId?: string | null;
  processingDurationMs?: number | null;
}

export interface IEventLogProcessingRepository {
  /**
   * Create a new event log processing record
   */
  create(
    request: CreateEventLogProcessingRequest,
    principal: Principal,
    tenantId: UUID,
  ): Promise<EventLogProcessingRecord>;

  /**
   * Find processing record by message ID
   */
  findByMessageId(
    messageId: string,
    principal: Principal,
    tenantId: UUID,
  ): Promise<EventLogProcessingRecord | null>;

  /**
   * Update an existing processing record
   */
  update(
    id: string,
    request: UpdateEventLogProcessingRequest,
    principal: Principal,
    tenantId: UUID,
  ): Promise<EventLogProcessingRecord>;

  /**
   * Check if a message has already been processed
   */
  isMessageProcessed(messageId: string, principal: Principal, tenantId: UUID): Promise<boolean>;

  /**
   * Find records ready for retry
   */
  findReadyForRetry(limit?: number): Promise<EventLogProcessingRecord[]>;

  /**
   * Clean up old processing records (housekeeping)
   */
  cleanupOldRecords(olderThanDays: number): Promise<number>;
}
