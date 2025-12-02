import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'retention-policy.delete' as const;

export type Request = {
  id: UUID;
};

export type Response = {
  success: boolean;
};

export type Deps = {
  retentionPolicyRepository: IRetentionPolicyRepository;
  authorizationService: IAuthorizationService;
};

export class DeleteRetentionPolicy implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { retentionPolicyRepository, authorizationService } = this.deps;

    // Enforce authorization
    await DeleteRetentionPolicy.enforceRetentionPolicyDelete(
      principal,
      request.id,
      resolvedTenantId,
      authorizationService,
    );

    // Fetch existing policy
    const policy = await retentionPolicyRepository.findById(request.id, resolvedTenantId);
    if (!policy) {
      throw new NotFoundError(`Retention policy with id ${request.id.attributes.value} not found`);
    }

    // Deactivate (soft delete) using domain method
    policy.deactivate(principal.userId);

    // Save to repository
    await retentionPolicyRepository.save(policy);

    return { success: true };
  };

  /**
   * Private static method for enforcing retention policy delete authorization
   */
  private static async enforceRetentionPolicyDelete(
    principal: Principal,
    policyId: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'retention-policy',
      uri: `tenant/${tenantId.attributes.value}/retention-policy/${policyId.attributes.value}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'delete', resource, 'fine');
  }
}

// Factory function
export const makeDeleteRetentionPolicy = (deps: Deps): DeleteRetentionPolicy => new DeleteRetentionPolicy(deps);
