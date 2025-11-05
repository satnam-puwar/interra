import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  CreatePIIAccessLogRequest,
  PIIAccessLogSearchCriteria,
  PaginatedPIIAccessLogResult,
  PIIAccessContext,
  PIIRiskFactors,
} from '@domain/entities/pii-access-log.entity';
import { type PIIAccessLog, calculatePIIRiskScore } from '@domain/entities/pii-access-log.entity';
import type { IPIIAccessLogService } from '@domain/interfaces/pii-access-log-service';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';

export class PIIAccessLogService implements IPIIAccessLogService {
  constructor(
    private readonly repository: IPIIAccessLogRepository,
    private readonly authClient: EventLogAuthorizationClient,
  ) {}

  async logAccess(
    request: CreatePIIAccessLogRequest,
    context: PIIAccessContext,
  ): Promise<PIIAccessLog> {
    // Calculate risk score
    const riskScore = PIIAccessLogService.calculateRiskScore(request, context);

    const enrichedRequest = {
      ...request,
      principalId: context.principalId,
      tenantId: context.tenantId,
      sessionId: context.sessionId,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      accessReason: context.accessReason,
      correlationId: context.correlationId,
      riskScore,
      complianceFlags: PIIAccessLogService.generateComplianceFlags(request, riskScore),
    };

    return this.repository.create(enrichedRequest);
  }

  async getAccessLogs(
    criteria: PIIAccessLogSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedPIIAccessLogResult> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIAuditRead(principal, undefined, resolvedTenantId);

    return this.repository.findMany(criteria, resolvedTenantId);
  }

  async getAccessLogById(
    id: string,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIAccessLog | null> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIAuditRead(principal, id, resolvedTenantId);

    return this.repository.findById(id, resolvedTenantId);
  }

  async getAccessLogsByEvent(
    eventLogId: string,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIAccessLog[]> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIAuditRead(principal, undefined, resolvedTenantId);

    return this.repository.findByEventLogId(eventLogId, resolvedTenantId);
  }

  async getHighRiskAccesses(
    minRiskScore: number,
    principal: Principal,
    tenantId?: UUID,
    limit?: number,
  ): Promise<PIIAccessLog[]> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIAuditRead(principal, undefined, resolvedTenantId);

    return this.repository.findHighRiskAccesses(minRiskScore, resolvedTenantId, limit);
  }

  async getUserAccessStats(
    userId: string,
    periodHours: number,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<{
    totalAccesses: number;
    uniqueEvents: number;
    averageRiskScore: number;
    highRiskAccesses: number;
  }> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIAuditRead(principal, undefined, resolvedTenantId);

    return this.repository.getAccessStats(userId, resolvedTenantId, periodHours);
  }

  private static calculateRiskScore(
    request: CreatePIIAccessLogRequest,
    _context: PIIAccessContext,
  ): number {
    const factors: PIIRiskFactors = {
      sensitivityLevel: PIIAccessLogService.inferSensitivityFromFields(request.piiFields),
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

  async generateComplianceReport(
    criteria: {
      startDate: string;
      endDate: string;
      includeDetails?: boolean;
      groupBy?: 'accessType' | 'accessor' | 'riskLevel' | 'complianceStatus';
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<{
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
  }> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIAuditRead(principal, undefined, resolvedTenantId);

    // Query access logs for the period
    const searchCriteria: PIIAccessLogSearchCriteria = {
      dateFrom: new Date(criteria.startDate),
      dateTo: new Date(criteria.endDate),
    };

    const accessLogs = await this.repository.findMany(searchCriteria, resolvedTenantId);

    // Calculate summary statistics
    const totalAccesses = accessLogs.items.length;
    const highRiskAccesses = accessLogs.items.filter(log => (log.riskScore ?? 0) >= 70).length;
    const complianceViolations = accessLogs.items.filter(log =>
      PIIAccessLogService.hasComplianceViolations(log),
    ).length;
    const averageRiskScore =
      totalAccesses > 0
        ? accessLogs.items.reduce((sum, log) => sum + (log.riskScore ?? 0), 0) / totalAccesses
        : 0;

    const report = {
      reportId: `report-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      generatedAt: new Date().toISOString(),
      period: {
        startDate: criteria.startDate,
        endDate: criteria.endDate,
      },
      summary: {
        totalAccesses,
        highRiskAccesses,
        complianceViolations,
        averageRiskScore: Math.round(averageRiskScore * 100) / 100,
      },
    };

    // Add details if requested
    if (criteria.includeDetails === true) {
      return {
        ...report,
        details: accessLogs.items.map(log => ({
          accessLogId: log.id,
          eventLogId: log.eventLogId,
          accessorId: log.principalId,
          accessType: log.accessType,
          riskScore: log.riskScore ?? 0,
          complianceIssues: PIIAccessLogService.getComplianceIssues(log),
          accessedAt: log.accessedAt.toISOString(),
        })),
      };
    }

    return report;
  }

  async getAuditTrail(
    eventLogId: string,
    options: {
      includeSystemAccess?: boolean;
      sortOrder?: 'asc' | 'desc';
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIAccessLog[]> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    await this.authClient.enforcePIIAuditRead(principal, undefined, resolvedTenantId);

    const accessLogs = await this.repository.findByEventLogId(eventLogId, resolvedTenantId);

    let filteredLogs = accessLogs;

    // Filter out system access if requested
    if (options.includeSystemAccess === false) {
      filteredLogs = accessLogs.filter(
        log => log.accessReason !== 'system_automated' && log.accessReason !== 'system_maintenance',
      );
    }

    // Sort by access time
    filteredLogs.sort((a, b) => {
      const comparison = a.accessedAt.getTime() - b.accessedAt.getTime();
      return options.sortOrder === 'desc' ? -comparison : comparison;
    });

    return filteredLogs;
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
        (flags.gdpr as { requiresNotification?: boolean; notified?: boolean })
          .requiresNotification === true &&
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
