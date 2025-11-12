import type { EventLog, EventSearchCriteria, PaginatedResult } from '@domain/entities/event-log.entity';
import type { IPiiHandler } from '@domain/interfaces/pii-handler.interface';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'event.search' as const;

export type Request = {
  criteria: EventSearchCriteria;
  piiLevel?: 'masked' | 'partial' | 'decrypted';
};

export type Response = {
  result: PaginatedResult<EventLog>;
};

export type Deps = {
  eventLogRepository: IEventLogRepository;
  authorizationService: IAuthorizationService;
  piiHandler: IPiiHandler;
};

export class SearchEvents implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventLogRepository, authorizationService, piiHandler } = this.deps;

    // Enforce authorization
    await SearchEvents.enforceEventRead(principal, resolvedTenantId, authorizationService);

    // Ensure tenant isolation
    const tenantScopedCriteria = {
      ...request.criteria,
      tenantId: resolvedTenantId.attributes.value,
    };

    // Fetch from repository
    const events = await eventLogRepository.findMany(tenantScopedCriteria, resolvedTenantId);

    // Apply PII handling to each event
    const piiLevel = request.piiLevel ?? 'masked';
    const processedEvents = events.data.map(event => piiHandler.applyPIIHandling(event, piiLevel));

    return {
      result: {
        ...events,
        data: processedEvents,
      },
    };
  };

  /**
   * Private static method for enforcing event read authorization
   */
  private static async enforceEventRead(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'event-log',
      uri: `tenant/${tenantId.attributes.value}/event/*`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

// Factory function
export const makeSearchEvents = (deps: Deps): SearchEvents => new SearchEvents(deps);
