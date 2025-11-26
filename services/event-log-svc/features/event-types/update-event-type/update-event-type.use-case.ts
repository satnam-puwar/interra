import type { EventType } from '@domain/entities/event-type.entity';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'event-type.update' as const;

export type Request = {
  id: UUID;
  description?: string;
  schemaVersion?: string;
  jsonSchema?: Record<string, unknown> | null;
};

export type Response = {
  eventType: EventType;
};

export type Deps = {
  eventTypeRepository: IEventTypeRepository;
  authorizationService: IAuthorizationService;
};

export class UpdateEventType implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventTypeRepository, authorizationService } = this.deps;

    const eventTypeId = request.id;

    // Enforce authorization
    await UpdateEventType.enforceEventTypeUpdate(principal, request.id, resolvedTenantId, authorizationService);

    // Fetch existing entity
    const entity = await eventTypeRepository.findById(eventTypeId, resolvedTenantId);
    if (!entity) {
      throw new NotFoundError(`Event type with id ${request.id.attributes.value} not found`);
    }

    // Apply updates using domain methods
    if (request.description !== undefined) {
      entity.updateDescription(request.description, principal.userId);
    }

    if (request.schemaVersion !== undefined || request.jsonSchema !== undefined) {
      const schemaVersion = request.schemaVersion ?? entity.attributes.schemaVersion;
      const jsonSchema = request.jsonSchema !== undefined ? request.jsonSchema : entity.attributes.jsonSchema;
      entity.updateSchema(schemaVersion, jsonSchema ?? null, principal.userId);
    }

    // Save to database
    const savedEntity = await eventTypeRepository.save(entity);

    return { eventType: savedEntity };
  };

  /**
   * Private static method for enforcing event type update authorization
   */
  private static async enforceEventTypeUpdate(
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

    await authorizationService.enforceOrThrow(principal, 'update', resource, 'fine');
  }
}

// Factory function
export const makeUpdateEventType = (deps: Deps): UpdateEventType => new UpdateEventType(deps);
