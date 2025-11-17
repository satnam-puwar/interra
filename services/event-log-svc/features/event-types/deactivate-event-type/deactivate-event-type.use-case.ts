import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'event-type.deactivate' as const;

export type Request = {
  id: UUID;
};

export type Response = {
  success: boolean;
};

export type Deps = {
  eventTypeRepository: IEventTypeRepository;
  authorizationService: IAuthorizationService;
};

export class DeactivateEventType implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventTypeRepository, authorizationService } = this.deps;

    const eventTypeId = request.id;

    // Enforce authorization
    await DeactivateEventType.enforceEventTypeDelete(principal, request.id, resolvedTenantId, authorizationService);

    // Fetch existing entity
    const entity = await eventTypeRepository.findById(eventTypeId, resolvedTenantId);
    if (!entity) {
      throw new NotFoundError(`Event type with id ${request.id.attributes.value} not found`);
    }

    // Deactivate using domain method
    entity.deactivate(principal.userId);

    // Save to database
    await eventTypeRepository.save(entity);

    return { success: true };
  };

  /**
   * Private static method for enforcing event type delete authorization
   */
  private static async enforceEventTypeDelete(
    principal: Principal,
    eventTypeId: UUID,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'event-type',
      id: eventTypeId.attributes.value,
      uri: `tenant/${tenantId.attributes.value}/event-type/${eventTypeId.attributes.value}`,
      tenant: tenantId,
      service: SERVICE_NAME,
    };

    await authorizationService.enforceOrThrow(principal, 'delete', resource, 'fine');
  }
}

// Factory function
export const makeDeactivateEventType = (deps: Deps): DeactivateEventType => new DeactivateEventType(deps);
