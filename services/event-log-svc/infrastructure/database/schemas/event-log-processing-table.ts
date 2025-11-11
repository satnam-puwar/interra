import type { Generated } from 'kysely';

export interface EventLogProcessingTable {
  id: Generated<string>;
  messageId: string;
  correlationId: string | null;
  tenantId: string;
  service: string;
  eventType: string;
  processingStatus: string;
  retryCount: number;
  maxRetries: number;
  errorMessage: string | null;
  errorDetails: Record<string, unknown> | null; // JSONB
  receivedAt: Generated<Date>;
  startedAt: Date | null;
  completedAt: Date | null;
  nextRetryAt: Date | null;
  createdEventId: string | null;
  messageSize: number | null;
  processingDurationMs: number | null;
}
