import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '@domain/entities/event-type.entity';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'event-type.get-many' as const;

export type Request = {
  criteria: EventTypeSearchCriteria;
};

export type Response = {
  result: PaginatedResult<EventType>;
};

export type Deps = {
  eventTypeRepository: IEventTypeRepository;
  authorizationService: IAuthorizationService;
};

export class GetEventTypes implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventTypeRepository, authorizationService } = this.deps;

    // Enforce authorization
    await GetEventTypes.enforceEventTypeRead(principal, resolvedTenantId, authorizationService);

    // Scope criteria to tenant
    const tenantScopedCriteria = {
      ...request.criteria,
      tenantId: resolvedTenantId,
    };

    // Fetch from repository
    const result = await eventTypeRepository.findMany(tenantScopedCriteria, resolvedTenantId);

    return { result };
  };

  /**
   * Private static method for enforcing event type read authorization
   */
  private static async enforceEventTypeRead(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'event-type',
      uri: `tenant/${tenantId.attributes.value}/event-type`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

// Factory function
export const makeGetEventTypes = (deps: Deps): GetEventTypes => new GetEventTypes(deps);
