import {
  type PaginatedRetentionPolicyResult,
  RetentionPolicy,
  type RetentionPolicySearchCriteria,
} from '@domain/entities/retention-policy.entity';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'retention-policy.list' as const;

export type Request = {
  criteria: RetentionPolicySearchCriteria;
};

export type Response = {
  result: PaginatedRetentionPolicyResult;
};

export type Deps = {
  retentionPolicyRepository: IRetentionPolicyRepository;
  authorizationService: IAuthorizationService;
};

export class ListRetentionPolicies implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { retentionPolicyRepository, authorizationService } = this.deps;

    // Enforce authorization
    await ListRetentionPolicies.enforceRetentionPolicyRead(principal, resolvedTenantId, authorizationService);

    // Ensure tenant isolation
    const tenantScopedCriteria = {
      ...request.criteria,
      tenantId: resolvedTenantId,
    };

    // Fetch from repository
    const result = await retentionPolicyRepository.findMany(tenantScopedCriteria, resolvedTenantId);

    return { result };
  };

  /**
   * Private static method for enforcing retention policy read authorization
   */
  private static async enforceRetentionPolicyRead(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'retention-policy',
      uri: `tenant/${tenantId.attributes.value}/retention-policy/`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

// Factory function
export const makeListRetentionPolicies = (deps: Deps): ListRetentionPolicies => new ListRetentionPolicies(deps);
