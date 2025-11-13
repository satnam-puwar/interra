import type { PIIAccessLogSearchCriteria, PaginatedPIIAccessLogResult } from '@domain/entities/pii-access-log.entity';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-access.list' as const;

export type Request = PIIAccessLogSearchCriteria;

export type Response = PaginatedPIIAccessLogResult;

export type Deps = {
  piiAccessLogRepository: IPIIAccessLogRepository;
  authorizationService: IAuthorizationService;
};

export class ListPIIAccessLogs implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiAccessLogRepository, authorizationService } = this.deps;

    // Enforce authorization
    await ListPIIAccessLogs.enforcePIIAuditRead(principal, resolvedTenantId, authorizationService);

    // Get access logs with criteria
    const result = await piiAccessLogRepository.findMany(request, resolvedTenantId);

    return result;
  };

  /**
   * Private static method for enforcing PII audit read authorization
   */
  private static async enforcePIIAuditRead(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'pii-audit',
      id: '*',
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/pii-audit`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'coarse');
  }
}

export const makeListPIIAccessLogs = (deps: Deps): ListPIIAccessLogs => new ListPIIAccessLogs(deps);
