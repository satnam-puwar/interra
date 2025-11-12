import type { EventLog } from '@domain/entities/event-log.entity';

/**
 * Service for handling PII masking and processing on event logs
 */
export interface IPiiHandler {
  /**
   * Apply PII handling to an event log based on the specified level
   * @param event - The event log to process
   * @param piiLevel - The level of PII handling ('masked' | 'partial' | 'decrypted')
   * @returns The processed event log
   */
  applyPIIHandling(event: EventLog, piiLevel: 'masked' | 'partial' | 'decrypted'): EventLog;
}
