import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  RetentionPolicy,
  CreateRetentionPolicyRequest,
  UpdateRetentionPolicyRequest,
  RetentionPolicySearchCriteria,
  PaginatedRetentionPolicyResult,
} from '../entities/retention-policy.entity';

export interface IRetentionPolicyService {
  createPolicy(
    request: CreateRetentionPolicyRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy>;

  getPolicyById(id: string, principal: Principal, tenantId?: UUID): Promise<RetentionPolicy | null>;

  getPolicies(
    criteria: RetentionPolicySearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedRetentionPolicyResult>;

  getDefaultPolicy(principal: Principal, tenantId?: UUID): Promise<RetentionPolicy | null>;

  getApplicablePolicy(
    service: string,
    eventType: string,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy | null>;

  updatePolicy(
    id: string,
    updates: UpdateRetentionPolicyRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy>;

  setAsDefault(id: string, principal: Principal, tenantId?: UUID): Promise<void>;

  deactivatePolicy(id: string, principal: Principal, tenantId?: UUID): Promise<void>;

  deletePolicy(id: string, principal: Principal, tenantId?: UUID): Promise<void>;
}
