import type { AggregationCriteria, AggregationResult } from '@domain/entities/event-log.entity';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'event.get-aggregate' as const;

export type Request = {
  criteria: AggregationCriteria;
};

export type Response = {
  result: AggregationResult;
};

export type Deps = {
  eventLogRepository: IEventLogRepository;
  authorizationService: IAuthorizationService;
};

export class GetAggregate implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventLogRepository, authorizationService } = this.deps;

    // Enforce authorization
    await GetAggregate.enforceAggregateAccess(principal, resolvedTenantId, authorizationService);

    // Ensure tenant isolation
    const tenantScopedCriteria = {
      ...request.criteria,
      tenantId: resolvedTenantId.attributes.value,
    };

    // Fetch aggregated data from repository
    const result = await eventLogRepository.aggregate(tenantScopedCriteria, resolvedTenantId);

    return { result };
  };

  /**
   * Private static method for enforcing aggregate access authorization
   */
  private static async enforceAggregateAccess(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'event-log',
      uri: `tenant/${tenantId.attributes.value}/event/aggregate`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'read', resource, 'fine');
  }
}

// Factory function
export const makeGetAggregate = (deps: Deps): GetAggregate => new GetAggregate(deps);
