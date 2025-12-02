import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';
import type { PIIClassificationRule } from '@domain/entities/pii-classification.entity';

export const key = 'pii-classification.get-rule' as const;

export type Request = {
  id: UUID;
};

export type Response = PIIClassificationRule;

export type Deps = {
  piiClassificationRuleRepository: IPIIClassificationRuleRepository;
  authorizationService: IAuthorizationService;
};

export class GetClassificationRule implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiClassificationRuleRepository, authorizationService } = this.deps;

    // Enforce authorization
    await GetClassificationRule.enforcePIIClassificationRead(
      principal,
      request.id,
      resolvedTenantId,
      authorizationService,
    );

    // Get existing rule
    const ruleId = request.id;
    const rule = await piiClassificationRuleRepository.findById(ruleId, resolvedTenantId);

    if (!rule) {
      throw new NotFoundError(`Unable to locate PIIClassificationRule with id ${request.id.attributes.value}`);
    }

    return rule;
  };

  /**
   * Private static method for enforcing PII classification write authorization
   */
  private static async enforcePIIClassificationRead(
    principal: Principal,
    id: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'pii-classification',
      id: id.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/pii-classification/${id.attributes.value}`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

export const makeGetClassificationRule = (deps: Deps): GetClassificationRule => new GetClassificationRule(deps);
