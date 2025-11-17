import type {
  PIIClassificationRule,
  UpdatePIIClassificationRuleRequest,
} from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import { UUID, type UUID as UUIDType } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-classification.update-rule' as const;

export type Request = {
  id: string;
  updates: UpdatePIIClassificationRuleRequest;
};

export type Response = {
  rule: PIIClassificationRule;
};

export type Deps = {
  piiClassificationRuleRepository: IPIIClassificationRuleRepository;
  authorizationService: IAuthorizationService;
};

export class UpdateClassificationRule implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiClassificationRuleRepository, authorizationService } = this.deps;

    // Enforce authorization
    await UpdateClassificationRule.enforcePIIClassificationWrite(
      principal,
      'update',
      request.id,
      resolvedTenantId,
      authorizationService,
    );

    // Get existing rule
    const ruleId = new UUID(request.id);
    const rule = await piiClassificationRuleRepository.findById(ruleId, resolvedTenantId);

    if (!rule) {
      throw new NotFoundError(`Unable to locate PIIClassificationRule with id ${request.id}`);
    }

    // Update rule using domain method
    rule.updateRule(request.updates, principal.userId);

    // Save updated rule
    const updatedRule = await piiClassificationRuleRepository.save(rule);

    return { rule: updatedRule };
  };

  /**
   * Private static method for enforcing PII classification write authorization
   */
  private static async enforcePIIClassificationWrite(
    principal: Principal,
    action: string,
    id: string | undefined,
    tenantId: UUIDType,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'pii-classification',
      id: id ?? '*',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri:
        id != null
          ? `tenant/${tenantId.attributes.value}/pii-classification/${id}`
          : `tenant/${tenantId.attributes.value}/pii-classification`,
    };

    await authorizationService.enforceOrThrow(principal, action, resource, 'fine');
  }
}

export const makeUpdateClassificationRule = (deps: Deps): UpdateClassificationRule =>
  new UpdateClassificationRule(deps);
