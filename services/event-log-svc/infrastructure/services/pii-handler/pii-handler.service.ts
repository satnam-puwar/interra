import type { EventLog, PIILevel } from '@domain/entities';
import {
  calculatePIIRiskScore,
  type CreatePIIAccessLogRequest,
  type PIIAccessLog,
  type PIIRiskFactors,
} from '@domain/entities/pii-access-log.entity';
import type { IPIIHandler } from '@domain/interfaces/pii-handler.interface';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Service implementation for handling PII masking and processing on event logs
 */
export class PiiHandlerService implements IPIIHandler {
  constructor(private readonly piiAccessLogRepository: IPIIAccessLogRepository) {}

  /**
   * Apply PII handling to an event log based on the specified level
   */
  applyPIIHandling(event: EventLog, piiLevel: PIILevel): EventLog {
    if (!event.piiClassification || piiLevel === 'masked') {
      return this.maskPIIFields(event);
    }

    // For now, just return the event as-is for partial/decrypted levels
    // Full implementation would include decryption logic
    return event;
  }

  async logAccess(request: CreatePIIAccessLogRequest): Promise<PIIAccessLog> {
    // Calculate risk score
    const riskScore = PiiHandlerService.calculateRiskScore(request);

    const accessLog: PIIAccessLog = {
      ...request,
      id: new UUID(),
      accessedAt: new Date(),
      createdAt: new Date(),
      riskScore,
      complianceFlags: PiiHandlerService.generateComplianceFlags(request, riskScore),
    };

    return this.piiAccessLogRepository.create(accessLog);
  }

  /**
   * Mask PII fields in the event data based on the PII classification
   */
  private maskPIIFields(event: EventLog): EventLog {
    const maskedEventData = { ...event.eventData };

    if (event.piiClassification) {
      for (const piiField of event.piiClassification) {
        if (maskedEventData[piiField.field] !== undefined) {
          const fieldValue = maskedEventData[piiField.field];
          const stringValue = typeof fieldValue === 'string' ? fieldValue : JSON.stringify(fieldValue);
          maskedEventData[piiField.field] = this.applyMasking(
            stringValue,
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
  // eslint-disable-next-line @typescript-eslint/class-methods-use-this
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

  private static calculateRiskScore(request: CreatePIIAccessLogRequest): number {
    const factors: PIIRiskFactors = {
      sensitivityLevel: PiiHandlerService.inferSensitivityFromFields(request.piiFields),
      accessTime: new Date().getHours(),
      accessFrequency: 1, // Would need historical data
      dataVolume: request.piiFields.length,
      userRiskProfile: 0, // Would need user risk assessment
      networkRisk: 0, // Would need IP/location risk assessment
    };

    return calculatePIIRiskScore(factors);
  }

  private static inferSensitivityFromFields(piiFields: string[]): number {
    // Basic sensitivity inference based on field names
    let maxSensitivity = 1;

    for (const field of piiFields) {
      const fieldLower = field.toLowerCase();

      if (fieldLower.includes('ssn') || fieldLower.includes('tax')) {
        maxSensitivity = Math.max(maxSensitivity, 5);
      } else if (fieldLower.includes('card') || fieldLower.includes('payment')) {
        maxSensitivity = Math.max(maxSensitivity, 5);
      } else if (fieldLower.includes('health') || fieldLower.includes('medical')) {
        maxSensitivity = Math.max(maxSensitivity, 5);
      } else if (fieldLower.includes('email') || fieldLower.includes('phone')) {
        maxSensitivity = Math.max(maxSensitivity, 3);
      } else if (fieldLower.includes('address') || fieldLower.includes('location')) {
        maxSensitivity = Math.max(maxSensitivity, 3);
      } else {
        maxSensitivity = Math.max(maxSensitivity, 2);
      }
    }

    return maxSensitivity;
  }

  private static generateComplianceFlags(
    _request: CreatePIIAccessLogRequest,
    riskScore: number,
  ): Record<string, unknown> {
    return {
      gdpr: {
        articleApplies: ['6', '32'], // Processing and security
        requiresNotification: riskScore >= 80, // High-risk access
        retentionRequired: true,
      },
      ccpa: {
        accessLogged: true,
        consumerRightsMayApply: true,
      },
      riskAssessment: {
        score: riskScore,
        level: riskScore >= 80 ? 'critical' : riskScore >= 60 ? 'high' : 'medium',
        alertRequired: riskScore >= 70,
      },
    };
  }
}
