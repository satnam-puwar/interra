import type { PIIDetectionMethod, PIIMaskingStrategy, PIIType } from '@domain/entities/pii-classification.entity';
import { PIIClassificationRule } from '@domain/entities/pii-classification.entity';
import type { IPIIClassificationRuleRepository } from '@domain/repositories/pii-classification-rule.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-classification.create-rule' as const;

export type Request = {
  ruleName: string;
  description?: string | undefined;
  fieldPattern: string;
  valuePattern?: string | undefined;
  piiType: PIIType;
  sensitivityLevel: number;
  detectionMethod?: PIIDetectionMethod | undefined;
  maskingStrategy?: PIIMaskingStrategy | undefined;
  appliesToServices?: string[] | undefined;
  appliesToEventTypes?: string[] | undefined;
  confidenceThreshold?: number | undefined;
  priority?: number | undefined;
};

export type Response = {
  rule: PIIClassificationRule;
};

export type Deps = {
  piiClassificationRuleRepository: IPIIClassificationRuleRepository;
  authorizationService: IAuthorizationService;
};

export class CreateClassificationRule implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiClassificationRuleRepository, authorizationService } = this.deps;

    // Enforce authorization
    await CreateClassificationRule.enforcePIIClassificationWrite(
      principal,
      'create',
      resolvedTenantId,
      authorizationService,
    );

    // Create rule entity
    const attributes = {
      tenantId: resolvedTenantId,
      ruleName: request.ruleName,
      description: request.description ?? null,
      fieldPattern: request.fieldPattern,
      valuePattern: request.valuePattern ?? null,
      piiType: request.piiType,
      sensitivityLevel: request.sensitivityLevel,
      detectionMethod: request.detectionMethod ?? 'regex',
      maskingStrategy: request.maskingStrategy ?? 'redact',
      appliesToServices: request.appliesToServices ?? null,
      appliesToEventTypes: request.appliesToEventTypes ?? null,
      confidenceThreshold: request.confidenceThreshold ?? null,
      isActive: true,
      priority: request.priority ?? 50,
    };

    const metadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    };

    const rule = PIIClassificationRule.create(attributes, metadata);

    // Save to repository
    const savedRule = await piiClassificationRuleRepository.save(rule);

    return { rule: savedRule };
  };

  /**
   * Private static method for enforcing PII classification write authorization
   */
  private static async enforcePIIClassificationWrite(
    principal: Principal,
    action: string,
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

    await authorizationService.enforceOrThrow(principal, action, resource, 'fine');
  }
}

export const makeCreateClassificationRule = (deps: Deps): CreateClassificationRule =>
  new CreateClassificationRule(deps);
