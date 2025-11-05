import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  PIIAccessLog,
  CreatePIIAccessLogRequest,
  PIIAccessLogSearchCriteria,
  PaginatedPIIAccessLogResult,
  PIIAccessContext,
} from '../entities/pii-access-log.entity';

export interface IPIIAccessLogService {
  logAccess(request: CreatePIIAccessLogRequest, context: PIIAccessContext): Promise<PIIAccessLog>;

  getAccessLogs(
    criteria: PIIAccessLogSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedPIIAccessLogResult>;

  getAccessLogById(id: string, principal: Principal, tenantId?: UUID): Promise<PIIAccessLog | null>;

  getAccessLogsByEvent(
    eventLogId: string,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIAccessLog[]>;

  getHighRiskAccesses(
    minRiskScore: number,
    principal: Principal,
    tenantId?: UUID,
    limit?: number,
  ): Promise<PIIAccessLog[]>;

  getUserAccessStats(
    userId: string,
    periodHours: number,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<{
    totalAccesses: number;
    uniqueEvents: number;
    averageRiskScore: number;
    highRiskAccesses: number;
  }>;

  generateComplianceReport(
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
  }>;

  getAuditTrail(
    eventLogId: string,
    options: {
      includeSystemAccess?: boolean;
      sortOrder?: 'asc' | 'desc';
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PIIAccessLog[]>;
}
