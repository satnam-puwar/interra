import type { EventLog } from '@domain/entities/event-log.entity';
import type { CreatePIIAccessLogRequest, PIIAccessLog } from '@domain/entities/pii-access-log.entity';

/**
 * Service for handling PII masking and processing on event logs
 */
export interface IPIIHandler {
  /**
   * Apply PII handling to an event log based on the specified level
   * @param event - The event log to process
   * @param piiLevel - The level of PII handling ('masked' | 'partial' | 'decrypted')
   * @returns The processed event log
   */
  applyPIIHandling(event: EventLog, piiLevel: 'masked' | 'partial' | 'decrypted'): EventLog;

  /**
   * Log access to PII data
   * @param request - The PII access log creation request
   * @returns The created PII access log entry
   */
  logAccess(request: CreatePIIAccessLogRequest): Promise<PIIAccessLog>;
}
