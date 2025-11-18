import type { PIIAccessLog } from '@domain/entities/pii-access-log.entity';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import { NotFoundError } from '@intterra/errors';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-access.get' as const;

export type Request = {
  id: UUID;
};

export type Response = {
  accessLog: PIIAccessLog;
};

export type Deps = {
  piiAccessLogRepository: IPIIAccessLogRepository;
  authorizationService: IAuthorizationService;
};

export class GetPIIAccessLog implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiAccessLogRepository, authorizationService } = this.deps;

    // Enforce authorization
    await GetPIIAccessLog.enforcePIIAuditRead(principal, request.id, resolvedTenantId, authorizationService);

    // Get access log
    const accessLog = await piiAccessLogRepository.findById(request.id.attributes.value, resolvedTenantId);

    if (!accessLog) {
      throw new NotFoundError(`Unable to locate PIIAccessLog with id ${request.id.attributes.value}`);
    }

    return { accessLog };
  };

  /**
   * Private static method for enforcing PII audit read authorization
   */
  private static async enforcePIIAuditRead(
    principal: Principal,
    id: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'pii-audit',
      id: id.attributes.value,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/pii-audit/${id.attributes.value}`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

export const makeGetPIIAccessLog = (deps: Deps): GetPIIAccessLog => new GetPIIAccessLog(deps);
