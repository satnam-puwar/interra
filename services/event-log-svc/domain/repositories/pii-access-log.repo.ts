import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  PIIAccessLog,
  PIIAccessLogSearchCriteria,
  PaginatedPIIAccessLogResult,
} from '../entities/pii-access-log.entity';

export interface IPIIAccessLogRepository {
  create(request: PIIAccessLog): Promise<PIIAccessLog>;
  findById(id: UUID, tenantId: UUID): Promise<PIIAccessLog | null>;
  findMany(criteria: PIIAccessLogSearchCriteria, tenantId: UUID): Promise<PaginatedPIIAccessLogResult>;
  findByEventLogId(eventLogId: UUID, tenantId: UUID): Promise<PIIAccessLog[]>;
  findByPrincipalId(principalId: UUID, tenantId: UUID): Promise<PIIAccessLog[]>;
  findHighRiskAccesses(minRiskScore: number, tenantId: UUID, limit?: number): Promise<PIIAccessLog[]>;
  getAccessStats(
    principalId: UUID,
    tenantId: UUID,
    periodHours: number,
  ): Promise<{
    totalAccesses: number;
    uniqueEvents: number;
    averageRiskScore: number;
    highRiskAccesses: number;
  }>;
}
