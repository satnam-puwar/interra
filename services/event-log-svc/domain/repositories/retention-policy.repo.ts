import type { UUID } from '@intterra/shared-domain/value-objects';
import type { RetentionPolicy, RetentionPolicySearchCriteria, PaginatedResult } from '@domain/entities';

export interface IRetentionPolicyRepository {
  save(entity: RetentionPolicy): Promise<RetentionPolicy>;
  findById(id: UUID, tenantId: UUID): Promise<RetentionPolicy | null>;
  findMany(criteria: RetentionPolicySearchCriteria, tenantId: UUID): Promise<PaginatedResult<RetentionPolicy>>;
  findDefaultPolicy(tenantId: UUID): Promise<RetentionPolicy | null>;
  findApplicablePolicy(tenantId: UUID, service?: string, eventType?: string): Promise<RetentionPolicy | null>;
}
