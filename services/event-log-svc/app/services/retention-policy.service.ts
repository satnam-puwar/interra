import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  RetentionPolicy,
  CreateRetentionPolicyRequest,
  UpdateRetentionPolicyRequest,
  RetentionPolicySearchCriteria,
  PaginatedRetentionPolicyResult,
} from '@domain/entities/retention-policy.entity';
import type { IRetentionPolicyService } from '@domain/interfaces/retention-policy-service';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';

export class RetentionPolicyService implements IRetentionPolicyService {
  constructor(
    private readonly repository: IRetentionPolicyRepository,
    private readonly authClient: EventLogAuthorizationClient,
  ) {}

  async createPolicy(
    request: CreateRetentionPolicyRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(
      principal,
      'create',
      undefined,
      resolvedTenantId,
    );

    return this.repository.create({
      ...request,
      tenantId: resolvedTenantId.attributes.value,
      createdBy: principal.userId.attributes.value,
    });
  }

  async getPolicyById(
    id: string,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy | null> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyRead(principal, resolvedTenantId);

    return this.repository.findById(id, resolvedTenantId);
  }

  async getPolicies(
    criteria: RetentionPolicySearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedRetentionPolicyResult> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyRead(principal, resolvedTenantId);

    return this.repository.findMany(criteria, resolvedTenantId);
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
    updates: UpdateRetentionPolicyRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<RetentionPolicy> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'update', id, resolvedTenantId);

    return this.repository.update(
      id,
      {
        ...updates,
        updatedBy: principal.userId.attributes.value,
      },
      resolvedTenantId,
    );
  }

  async setAsDefault(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'update', id, resolvedTenantId);

    await this.repository.setAsDefault(id, resolvedTenantId, principal.userId.attributes.value);
  }

  async deactivatePolicy(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'update', id, resolvedTenantId);

    await this.repository.deactivate(id, resolvedTenantId, principal.userId.attributes.value);
  }

  async deletePolicy(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const resolvedTenantId = tenantId ?? principal.tenantId;

    // Authorization check
    await this.authClient.enforceRetentionPolicyWrite(principal, 'delete', id, resolvedTenantId);

    await this.repository.softDelete(id, resolvedTenantId, principal.userId.attributes.value);
  }
}
