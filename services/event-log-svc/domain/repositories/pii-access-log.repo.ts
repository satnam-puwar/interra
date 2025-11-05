import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  PIIAccessLog,
  CreatePIIAccessLogRequest,
  PIIAccessLogSearchCriteria,
  PaginatedPIIAccessLogResult,
} from '../entities/pii-access-log.entity';

export interface IPIIAccessLogRepository {
  create(request: CreatePIIAccessLogRequest): Promise<PIIAccessLog>;
  findById(id: string, tenantId: UUID): Promise<PIIAccessLog | null>;
  findMany(
    criteria: PIIAccessLogSearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedPIIAccessLogResult>;
  findByEventLogId(eventLogId: string, tenantId: UUID): Promise<PIIAccessLog[]>;
  findByPrincipalId(principalId: string, tenantId: UUID): Promise<PIIAccessLog[]>;
  findHighRiskAccesses(
    minRiskScore: number,
    tenantId: UUID,
    limit?: number,
  ): Promise<PIIAccessLog[]>;
  getAccessStats(
    principalId: string,
    tenantId: UUID,
    periodHours: number,
  ): Promise<{
    totalAccesses: number;
    uniqueEvents: number;
    averageRiskScore: number;
    highRiskAccesses: number;
  }>;
}
