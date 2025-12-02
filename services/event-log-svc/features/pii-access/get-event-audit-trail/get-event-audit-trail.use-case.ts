import type { PIIAccessLog } from '@domain/entities/pii-access-log.entity';
import type { IPIIAccessLogRepository } from '@domain/repositories/pii-access-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'pii-access.event-audit-trail' as const;

export type Request = {
  eventLogId: UUID;
  options: {
    includeSystemAccess: boolean | undefined;
    sortOrder: 'asc' | 'desc' | undefined;
  };
};

export type Response = PIIAccessLog[];

export type Deps = {
  piiAccessLogRepository: IPIIAccessLogRepository;
  authorizationService: IAuthorizationService;
};

export class GetEventAuditTrail implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { piiAccessLogRepository, authorizationService } = this.deps;
    const { eventLogId, options } = request;

    // Enforce authorization
    await GetEventAuditTrail.enforcePIIAuditRead(principal, resolvedTenantId, authorizationService);

    const accessLogs = await piiAccessLogRepository.findByEventLogId(eventLogId, resolvedTenantId);

    let filteredLogs = accessLogs;

    // Filter out system access if requested
    if (options.includeSystemAccess === false) {
      filteredLogs = accessLogs.filter(
        log => log.accessReason !== 'system_automated' && log.accessReason !== 'system_maintenance',
      );
    }

    // Sort by access time
    filteredLogs.sort((a, b) => {
      const comparison = a.accessedAt.getTime() - b.accessedAt.getTime();
      return options.sortOrder === 'desc' ? -comparison : comparison;
    });

    return filteredLogs;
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
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/pii-audit`,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

export const makeGetEventAuditTrail = (deps: Deps): GetEventAuditTrail => new GetEventAuditTrail(deps);
