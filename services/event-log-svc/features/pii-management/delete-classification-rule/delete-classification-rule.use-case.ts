import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-classification.delete-rule' as const;

export type Request = {
  id: UUID;
};

export type Response = {
  success: boolean;
};

export type Deps = {
  piiClassificationRuleRepository: IPIIClassificationRuleRepository;
  authorizationService: IAuthorizationService;
};

export class DeleteClassificationRule implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiClassificationRuleRepository, authorizationService } = this.deps;

    // Enforce authorization
    await DeleteClassificationRule.enforcePIIClassificationWrite(
      principal,
      'delete',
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

    // Deactivate rule using domain method
    rule.deactivate(principal.userId);

    // Save deactivated rule
    await piiClassificationRuleRepository.save(rule);

    return { success: true };
  };

  /**
   * Private static method for enforcing PII classification write authorization
   */
  private static async enforcePIIClassificationWrite(
    principal: Principal,
    action: string,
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

    await authorizationService.enforceOrThrow(principal, action, resource, 'fine');
  }
}

export const makeDeleteClassificationRule = (deps: Deps): DeleteClassificationRule =>
  new DeleteClassificationRule(deps);
