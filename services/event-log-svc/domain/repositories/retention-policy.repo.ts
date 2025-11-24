import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  PaginatedRetentionPolicyResult,
  RetentionPolicy,
  RetentionPolicySearchCriteria,
} from '../entities/retention-policy.entity';

export interface IRetentionPolicyRepository {
  save(entity: RetentionPolicy): Promise<RetentionPolicy>;
  findById(id: UUID, tenantId: UUID): Promise<RetentionPolicy | null>;
  findMany(criteria: RetentionPolicySearchCriteria, tenantId: UUID): Promise<PaginatedRetentionPolicyResult>;
  findDefaultPolicy(tenantId: UUID): Promise<RetentionPolicy | null>;
  findApplicablePolicy(tenantId: UUID, service?: string, eventType?: string): Promise<RetentionPolicy | null>;
}
