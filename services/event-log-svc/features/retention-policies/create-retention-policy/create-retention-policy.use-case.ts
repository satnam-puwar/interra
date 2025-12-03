import { RetentionPolicy } from '@domain/entities/retention-policy.entity';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'retention-policy.create' as const;

export type Request = {
  policyName: string;
  description?: string;
  retentionPeriodDays: number;
  piiRetentionPeriodDays?: number;
  legalBasis?: string;
  appliesToServices?: string[];
  appliesToEventTypes?: string[];
  autoDeleteEnabled?: boolean;
  isDefault?: boolean;
};

export type Response = {
  policy: RetentionPolicy;
};

export type Deps = {
  retentionPolicyRepository: IRetentionPolicyRepository;
  authorizationService: IAuthorizationService;
};

export class CreateRetentionPolicy implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { retentionPolicyRepository, authorizationService } = this.deps;

    // Enforce authorization
    await CreateRetentionPolicy.enforceRetentionPolicyCreate(principal, resolvedTenantId, authorizationService);

    // Create policy entity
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

    // Save to repository
    const savedPolicy = await retentionPolicyRepository.save(policy);

    return { policy: savedPolicy };
  };

  /**
   * Private static method for enforcing retention policy create authorization
   */
  private static async enforceRetentionPolicyCreate(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'retention-policy',
      uri: `tenant/${tenantId.attributes.value}/retention-policy`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'create', resource, 'fine');
  }
}

// Factory function
export const makeCreateRetentionPolicy = (deps: Deps): CreateRetentionPolicy => new CreateRetentionPolicy(deps);
