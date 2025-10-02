import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  RetentionPolicy,
  CreateRetentionPolicyRequest,
  UpdateRetentionPolicyRequest,
  RetentionPolicySearchCriteria,
  PaginatedRetentionPolicyResult,
} from '../entities/retention-policy.entity';

export interface IRetentionPolicyRepository {
  create(request: CreateRetentionPolicyRequest): Promise<RetentionPolicy>;
  findById(id: string, tenantId: UUID): Promise<RetentionPolicy | null>;
  findMany(
    criteria: RetentionPolicySearchCriteria,
    tenantId: UUID,
  ): Promise<PaginatedRetentionPolicyResult>;
  findDefaultPolicy(tenantId: UUID): Promise<RetentionPolicy | null>;
  findApplicablePolicy(
    tenantId: UUID,
    service?: string,
    eventType?: string,
  ): Promise<RetentionPolicy | null>;
  update(
    id: string,
    updates: UpdateRetentionPolicyRequest,
    tenantId: UUID,
  ): Promise<RetentionPolicy>;
  setAsDefault(id: string, tenantId: UUID, updatedBy: string): Promise<void>;
  deactivate(id: string, tenantId: UUID, updatedBy: string): Promise<void>;
  softDelete(id: string, tenantId: UUID, updatedBy: string): Promise<void>;
}
