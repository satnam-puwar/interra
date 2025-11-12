import type { EventLog } from '@domain/entities/event-log.entity';
import type { IPiiHandler } from '@domain/interfaces/pii-handler.interface';

/**
 * Service implementation for handling PII masking and processing on event logs
 */
export class PiiHandlerService implements IPiiHandler {
  /**
   * Apply PII handling to an event log based on the specified level
   */
  applyPIIHandling(event: EventLog, piiLevel: 'masked' | 'partial' | 'decrypted'): EventLog {
    if (!event.piiClassification || piiLevel === 'masked') {
      return this.maskPIIFields(event);
    }

    // For now, just return the event as-is for partial/decrypted levels
    // Full implementation would include decryption logic
    return event;
  }

  /**
   * Mask PII fields in the event data based on the PII classification
   */
  private maskPIIFields(event: EventLog): EventLog {
    const maskedEventData = { ...event.eventData };

    if (event.piiClassification) {
      for (const piiField of event.piiClassification) {
        if (maskedEventData[piiField.field] !== undefined) {
          maskedEventData[piiField.field] = this.applyMasking(
            maskedEventData[piiField.field] as string,
            piiField.maskingStrategy,
          );
        }
      }
    }

    return {
      ...event,
      eventData: maskedEventData,
    };
  }

  /**
   * Apply masking strategy to a value
   */
  private applyMasking(value: string, strategy: string): string {
    switch (strategy) {
      case 'hash':
        return `***${value.slice(-4)}`;
      case 'redact':
        return '[REDACTED]';
      case 'tokenize':
        return `TOKEN_${Buffer.from(value).toString('base64').slice(0, 8)}`;
      case 'anonymize':
        return '[ANONYMIZED]';
      default:
        return '[MASKED]';
    }
  }
}
