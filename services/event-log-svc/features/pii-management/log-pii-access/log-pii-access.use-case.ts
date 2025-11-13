import type { CreatePIIAccessLogRequest, PIIAccessContext, PIIAccessLog } from '@domain/entities/pii-access-log.entity';
import { calculatePIIRiskScore, type PIIRiskFactors } from '@domain/entities/pii-access-log.entity';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';

export const key = 'pii-access.log' as const;

export type Request = {
  eventLogId: string;
  accessType: string;
  piiFields: string[];
  context: PIIAccessContext;
};

export type Response = {
  accessLog: PIIAccessLog;
};

export type Deps = {
  piiAccessLogRepository: IPIIAccessLogRepository;
};

export class LogPIIAccess implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (_ctx, request) => {
    const { piiAccessLogRepository } = this.deps;

    // Calculate risk score
    const riskScore = LogPIIAccess.calculateRiskScore(request, request.context);

    // Prepare enriched request
    const enrichedRequest: CreatePIIAccessLogRequest = {
      eventLogId: request.eventLogId,
      accessType: request.accessType,
      piiFields: request.piiFields,
      principalId: request.context.principalId,
      tenantId: request.context.tenantId,
      sessionId: request.context.sessionId,
      ipAddress: request.context.ipAddress,
      userAgent: request.context.userAgent,
      accessReason: request.context.accessReason,
      correlationId: request.context.correlationId,
      riskScore,
      complianceFlags: LogPIIAccess.generateComplianceFlags(riskScore),
    };

    // Create access log
    const accessLog = await piiAccessLogRepository.create(enrichedRequest);

    return { accessLog };
  };

  private static calculateRiskScore(request: Request, context: PIIAccessContext): number {
    const factors: PIIRiskFactors = {
      sensitivityLevel: LogPIIAccess.inferSensitivityFromFields(request.piiFields),
      accessTime: new Date().getHours(),
      accessFrequency: 1, // Would need historical data
      dataVolume: request.piiFields.length,
      userRiskProfile: 0, // Would need user risk assessment
      networkRisk: 0, // Would need IP/location risk assessment
    };

    return calculatePIIRiskScore(factors);
  }

  private static inferSensitivityFromFields(piiFields: string[]): number {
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

  private static generateComplianceFlags(riskScore: number): Record<string, unknown> {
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

export const makeLogPIIAccess = (deps: Deps): LogPIIAccess => new LogPIIAccess(deps);
