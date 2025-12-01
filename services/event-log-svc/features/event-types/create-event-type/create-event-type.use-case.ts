import type { EventType } from '@domain/entities/event-type.entity';
import { EventType as EventTypeEntity } from '@domain/entities/event-type.entity';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { IAuthorizationService, Principal, Resource } from '@intterra/authz';
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

export const key = 'event-type.create' as const;

export type Request = {
  service: string;
  eventType: string;
  description: string;
  schemaVersion: string;
  jsonSchema?: Record<string, unknown> | null;
};

export type Response = {
  eventType: EventType;
};

export type Deps = {
  eventTypeRepository: IEventTypeRepository;
  authorizationService: IAuthorizationService;
};

export class CreateEventType implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventTypeRepository, authorizationService } = this.deps;

    // Enforce authorization
    await CreateEventType.enforceEventTypeCreate(principal, resolvedTenantId, authorizationService);

    // Create new entity
    const entity = EventTypeEntity.create(
      {
        tenantId: resolvedTenantId,
        service: request.service,
        eventType: request.eventType,
        description: request.description,
        schemaVersion: request.schemaVersion,
        jsonSchema: request.jsonSchema ?? null,
        isActive: true,
      },
      {
        createdBy: principal.userId,
        updatedBy: principal.userId,
      },
    );

    // Save to database
    const savedEntity = await eventTypeRepository.save(entity);

    return { eventType: savedEntity };
  };

  /**
   * Private static method for enforcing event type create authorization
   */
  private static async enforceEventTypeCreate(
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

    await authorizationService.enforceOrThrow(principal, 'create', resource, 'fine');
  }
}

// Factory function
export const makeCreateEventType = (deps: Deps): CreateEventType => new CreateEventType(deps);
