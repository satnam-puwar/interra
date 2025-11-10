import type { UUID } from '@intterra/shared-domain/value-objects';
import type { Principal } from '@intterra/authz';
import type {
  RetentionPolicy,
  RetentionPolicySearchCriteria,
  PaginatedRetentionPolicyResult,
} from '../entities/retention-policy.entity';

export interface IRetentionPolicyRepository {
  save(entity: RetentionPolicy, principal: Principal): Promise<RetentionPolicy>;
  findById(id: UUID, tenantId: UUID): Promise<RetentionPolicy | null>;
  findMany(criteria: RetentionPolicySearchCriteria, tenantId: UUID): Promise<PaginatedRetentionPolicyResult>;
  findDefaultPolicy(tenantId: UUID): Promise<RetentionPolicy | null>;
  findApplicablePolicy(tenantId: UUID, service?: string, eventType?: string): Promise<RetentionPolicy | null>;
}
