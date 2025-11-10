import {
  type PaginatedRetentionPolicyResult,
  RetentionPolicy,
  type RetentionPolicySearchCriteria,
} from '@domain/entities/retention-policy.entity';
import type { IEventLogAuthorizationClient, IRetentionPolicyService } from '@domain/interfaces';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { Principal } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import { UUID } from '@intterra/shared-domain/value-objects';

export class RetentionPolicyService implements IRetentionPolicyService {
  constructor(
    private readonly repository: IRetentionPolicyRepository,
    private readonly authClient: IEventLogAuthorizationClient,
  ) {}

  async createPolicy(
    request: {
      policyName: string;
      description?: string;
      retentionPeriodDays: number;
      piiRetentionPeriodDays?: number;
      legalBasis?: string;
      appliesToServices?: string[];
      appliesToEventTypes?: string[];
      autoDeleteEnabled?: boolean;
      isDefault?: boolean;
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'create', undefined, resolvedTenantId);

    const attributes = {
      tenantId: resolvedTenantId,
      policyName: request.policyName,
      description: request.description ?? null,
      retentionPeriodDays: request.retentionPeriodDays,
      piiRetentionPeriodDays: request.piiRetentionPeriodDays ?? null,
      legalBasis: request.legalBasis ?? null,
      appliesToServices: request.appliesToServices ?? null,
      appliesToEventTypes: request.appliesToEventTypes ?? null,
      autoDeleteEnabled: request.autoDeleteEnabled ?? false,
      isDefault: request.isDefault ?? false,
      isActive: true,
    };

    const metadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    };

    const policy = RetentionPolicy.create(attributes, metadata);

    return this.repository.save(policy, principal);
  }

  async getPolicyById(id: string, principal: Principal, tenantId?: UUID): Promise<RetentionPolicy | null> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyRead(principal, resolvedTenantId);

    return this.repository.findById(new UUID(id), resolvedTenantId);
  }

  async getPolicies(
    criteria: RetentionPolicySearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedRetentionPolicyResult> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyRead(principal, resolvedTenantId);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: resolvedTenantId,
    };

    return this.repository.findMany(tenantScopedCriteria, resolvedTenantId);
  }

  async getDefaultPolicy(principal: Principal, tenantId?: UUID): Promise<RetentionPolicy | null> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyRead(principal, resolvedTenantId);

    return this.repository.findDefaultPolicy(resolvedTenantId);
  }

  async getApplicablePolicy(
    service: string,
    eventType: string,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy | null> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyRead(principal, resolvedTenantId);

    return this.repository.findApplicablePolicy(resolvedTenantId, service, eventType);
  }

  async updatePolicy(
    id: string,
    updates: {
      policyName?: string;
      description?: string;
      retentionPeriodDays?: number;
      piiRetentionPeriodDays?: number;
      legalBasis?: string;
      appliesToServices?: string[];
      appliesToEventTypes?: string[];
      autoDeleteEnabled?: boolean;
      isDefault?: boolean;
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'update', id, resolvedTenantId);

    const policy = await this.repository.findById(new UUID(id), resolvedTenantId);
    if (!policy) {
      throw new NotFoundError(`Retention policy with id ${id} not found`);
    }

    policy.updatePolicy(updates, principal.userId);

    return this.repository.save(policy, principal);
  }

  async setAsDefault(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'update', id, resolvedTenantId);

    const policy = await this.repository.findById(new UUID(id), resolvedTenantId);
    if (!policy) {
      throw new NotFoundError(`Retention policy with id ${id} not found`);
    }

    policy.setAsDefault(principal.userId);

    await this.repository.save(policy, principal);
  }

  async deactivatePolicy(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'update', id, resolvedTenantId);

    const policy = await this.repository.findById(new UUID(id), resolvedTenantId);
    if (!policy) {
      throw new NotFoundError(`Retention policy with id ${id} not found`);
    }

    policy.deactivate(principal.userId);

    await this.repository.save(policy, principal);
  }

  async deletePolicy(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'delete', id, resolvedTenantId);

    // For now, deactivation is our "soft delete" - if hard delete is needed,
    // add an isDeleted property to the entity and a delete() domain method
    const policy = await this.repository.findById(new UUID(id), resolvedTenantId);
    if (!policy) {
      throw new NotFoundError(`Retention policy with id ${id} not found`);
    }

    policy.deactivate(principal.userId);

    await this.repository.save(policy, principal);
  }
}
