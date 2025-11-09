import type { UUID } from '@intterra/shared-domain/value-objects';
import type { EntityMetadata } from '@intterra/shared-domain/entities';
import type {
  RetentionPolicy,
  RetentionPolicySearchCriteria,
  PaginatedRetentionPolicyResult,
  RetentionPolicyAttributes,
} from '../entities/retention-policy.entity';

export interface IRetentionPolicyRepository {
  create(attributes: RetentionPolicyAttributes, metadata: EntityMetadata): Promise<RetentionPolicy>;
  findById(id: UUID, tenantId: UUID): Promise<RetentionPolicy | null>;
  findMany(criteria: RetentionPolicySearchCriteria, tenantId: UUID): Promise<PaginatedRetentionPolicyResult>;
  findDefaultPolicy(tenantId: UUID): Promise<RetentionPolicy | null>;
  findApplicablePolicy(tenantId: UUID, service?: string, eventType?: string): Promise<RetentionPolicy | null>;
  update(id: UUID, updates: Partial<RetentionPolicyAttributes>, tenantId: UUID, userId: UUID): Promise<RetentionPolicy>;
  setAsDefault(id: UUID, tenantId: UUID, userId: UUID): Promise<void>;
  deactivate(id: UUID, tenantId: UUID, userId: UUID): Promise<void>;
  softDelete(id: UUID, tenantId: UUID, userId: UUID): Promise<void>;
}
