import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'retention-policy.set-default' as const;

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

export class SetDefaultRetentionPolicy implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { retentionPolicyRepository, authorizationService } = this.deps;

    // Enforce authorization
    await SetDefaultRetentionPolicy.enforceRetentionPolicyUpdate(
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

    // Set as default using domain method
    policy.setAsDefault(principal.userId);

    // Save to repository
    await retentionPolicyRepository.save(policy);

    return { success: true };
  };

  /**
   * Private static method for enforcing retention policy update authorization
   */
  private static async enforceRetentionPolicyUpdate(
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

    await authorizationService.enforceOrThrow(principal, 'update', resource, 'fine');
  }
}

// Factory function
export const makeSetDefaultRetentionPolicy = (deps: Deps): SetDefaultRetentionPolicy =>
  new SetDefaultRetentionPolicy(deps);
