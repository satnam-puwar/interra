import type {
  PIIClassificationRuleSearchCriteria,
  PaginatedPIIClassificationRuleResult,
} from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-classification.get-rules' as const;

export type Request = PIIClassificationRuleSearchCriteria;

export type Response = PaginatedPIIClassificationRuleResult;

export type Deps = {
  piiClassificationRuleRepository: IPIIClassificationRuleRepository;
  authorizationService: IAuthorizationService;
};

export class GetClassificationRules implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiClassificationRuleRepository, authorizationService } = this.deps;

    // Enforce authorization
    await GetClassificationRules.enforcePIIClassificationRead(principal, resolvedTenantId, authorizationService);

    // Get rules with criteria
    const result = await piiClassificationRuleRepository.findMany(request, resolvedTenantId);

    return result;
  };

  /**
   * Private static method for enforcing PII classification read authorization
   */
  private static async enforcePIIClassificationRead(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'pii-classification',
      id: '*',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/pii-classification`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'coarse');
  }
}

export const makeGetClassificationRules = (deps: Deps): GetClassificationRules => new GetClassificationRules(deps);
