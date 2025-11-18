import type { PIIAccessLog, PIIAccessLogSearchCriteria } from '@domain/entities/pii-access-log.entity';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-access.get-pii-compliance-report' as const;

export type Request = {
  startDate: string;
  endDate: string;
  includeDetails?: boolean;
  groupBy?: 'accessType' | 'accessor' | 'riskLevel' | 'complianceStatus';
};

export type Response = {
  reportId: string;
  generatedAt: string;
  period: { startDate: string; endDate: string };
  summary: {
    totalAccesses: number;
    highRiskAccesses: number;
    complianceViolations: number;
    averageRiskScore: number;
  };
  details?: Array<{
    accessLogId: string;
    eventLogId: string;
    accessorId: string;
    accessType: string;
    riskScore: number;
    complianceIssues: string[];
    accessedAt: string;
  }>;
};

export type Deps = {
  piiAccessLogRepository: IPIIAccessLogRepository;
  authorizationService: IAuthorizationService;
};

export class GetPIIComplianceReport implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiAccessLogRepository, authorizationService } = this.deps;

    // Enforce authorization
    await GetPIIComplianceReport.enforcePIIAuditRead(principal, resolvedTenantId, authorizationService);

    // Query access logs for the period
    const searchCriteria: PIIAccessLogSearchCriteria = {
      dateFrom: new Date(request.startDate),
      dateTo: new Date(request.endDate),
    };

    const accessLogs = await piiAccessLogRepository.findMany(searchCriteria, resolvedTenantId);

    // Calculate summary statistics
    const totalAccesses = accessLogs.items.length;
    const highRiskAccesses = accessLogs.items.filter(log => (log.riskScore ?? 0) >= 70).length;
    const complianceViolations = accessLogs.items.filter(log =>
      GetPIIComplianceReport.hasComplianceViolations(log),
    ).length;
    const averageRiskScore =
      totalAccesses > 0 ? accessLogs.items.reduce((sum, log) => sum + (log.riskScore ?? 0), 0) / totalAccesses : 0;

    const report: Response = {
      reportId: `report-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      generatedAt: new Date().toISOString(),
      period: {
        startDate: request.startDate,
        endDate: request.endDate,
      },
      summary: {
        totalAccesses,
        highRiskAccesses,
        complianceViolations,
        averageRiskScore: Math.round(averageRiskScore * 100) / 100,
      },
    };

    // Add details if requested
    if (request.includeDetails === true) {
      return {
        ...report,
        details: accessLogs.items.map(log => ({
          accessLogId: log.id.attributes.value,
          eventLogId: log.eventLogId.attributes.value,
          accessorId: log.principalId.attributes.value,
          accessType: log.accessType,
          riskScore: log.riskScore ?? 0,
          complianceIssues: GetPIIComplianceReport.getComplianceIssues(log),
          accessedAt: log.accessedAt.toISOString(),
        })),
      };
    }

    return report;
  };

  /**
   * Private static method for enforcing PII audit read authorization
   */
  private static async enforcePIIAuditRead(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;
    const resource: Resource = {
      kind: 'pii-audit',
      uri: `tenant/${targetTenant.attributes.value}/pii-audit/`,
      tenant: targetTenant,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }

  private static hasComplianceViolations(log: PIIAccessLog): boolean {
    const riskScore = log.riskScore ?? 0;

    // Consider high risk scores as potential violations
    if (riskScore >= 80) {
      return true;
    }

    // Check for missing required fields
    if (log.accessReason == null || log.accessReason === '') {
      return true;
    }

    // Check compliance flags if available
    if (log.complianceFlags) {
      const flags = log.complianceFlags as Record<string, unknown>;

      const riskAssessment = flags.riskAssessment as { alertRequired?: boolean } | undefined;
      if (riskAssessment?.alertRequired === true) {
        return true;
      }

      if (
        typeof flags.gdpr === 'object' &&
        flags.gdpr !== null &&
        'requiresNotification' in flags.gdpr &&
        'notified' in flags.gdpr &&
        (flags.gdpr as { requiresNotification?: boolean; notified?: boolean }).requiresNotification === true &&
        (flags.gdpr as { requiresNotification?: boolean; notified?: boolean }).notified !== true
      ) {
        return true;
      }
    }

    return false;
  }

  private static getComplianceIssues(log: PIIAccessLog): string[] {
    const issues: string[] = [];
    const riskScore = log.riskScore ?? 0;

    if (riskScore >= 80) {
      issues.push('high_risk_access');
    }

    if (log.accessReason == null || log.accessReason === '') {
      issues.push('missing_access_reason');
    }

    if (log.complianceFlags) {
      const flags = log.complianceFlags as Record<string, unknown>;

      const riskAssessment = flags.riskAssessment as Record<string, unknown> | undefined;
      if (riskAssessment?.alertRequired === true) {
        issues.push('risk_alert_triggered');
      }

      const gdprFlags = flags.gdpr as Record<string, unknown> | undefined;
      if (gdprFlags?.requiresNotification === true && gdprFlags?.notified !== true) {
        issues.push('gdpr_notification_required');
      }
    }

    // Check for suspicious patterns
    if (log.accessedAt.getHours() < 6 || log.accessedAt.getHours() > 22) {
      issues.push('off_hours_access');
    }

    if (log.piiFields.length > 10) {
      issues.push('excessive_data_access');
    }

    return issues;
  }
}

export const makeGetPIIComplianceReport = (deps: Deps): GetPIIComplianceReport => new GetPIIComplianceReport(deps);
