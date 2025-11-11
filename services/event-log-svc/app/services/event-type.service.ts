import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '@domain/entities/event-type.entity';
import { EventType as EventTypeEntity } from '@domain/entities/event-type.entity';
import type { IEventLogAuthorizationClient, IEventTypeService } from '@domain/interfaces';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { Principal } from '@intterra/authz';
import { NotFoundError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class EventTypeService implements IEventTypeService {
  constructor(
    private readonly eventTypeRepository: IEventTypeRepository,
    private readonly authorizationClient: IEventLogAuthorizationClient,
  ) {}

  async createEventType(
    request: {
      tenantId: UUID;
      service: string;
      eventType: string;
      description: string;
      schemaVersion: string;
      jsonSchema?: Record<string, unknown>;
      createdBy: UUID;
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<EventType> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'create', undefined, targetTenant);

    // Create new entity
    const entity = EventTypeEntity.create(
      {
        tenantId: targetTenant,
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
    return await this.eventTypeRepository.save(entity, principal);
  }

  async getEventTypes(
    criteria: EventTypeSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedResult<EventType>> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'read', undefined, targetTenant);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    return await this.eventTypeRepository.findMany(tenantScopedCriteria, targetTenant);
  }

  async updateEventType(
    id: UUID,
    updates: {
      description?: string;
      schemaVersion?: string;
      jsonSchema?: Record<string, unknown> | null;
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<EventType> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'update', id.attributes.value, targetTenant);

    // Fetch existing entity
    const entity = await this.eventTypeRepository.findById(id, targetTenant);
    if (!entity) {
      throw new NotFoundError(`Event type with id ${id.attributes.value} not found`);
    }

    // Apply updates using domain methods
    if (updates.description !== undefined) {
      entity.updateDescription(updates.description, principal.userId);
    }
    if (updates.schemaVersion !== undefined || updates.jsonSchema !== undefined) {
      const schemaVersion = updates.schemaVersion ?? entity.attributes.schemaVersion;
      const jsonSchema = updates.jsonSchema !== undefined ? updates.jsonSchema : entity.attributes.jsonSchema;
      entity.updateSchema(schemaVersion, jsonSchema ?? null, principal.userId);
    }

    // Save to database
    return await this.eventTypeRepository.save(entity, principal);
  }

  async deactivateEventType(id: UUID, principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'delete', id.attributes.value, targetTenant);

    // Fetch existing entity
    const entity = await this.eventTypeRepository.findById(id, targetTenant);
    if (!entity) {
      throw new NotFoundError(`Event type with id ${id.attributes.value} not found`);
    }

    // Deactivate using domain method
    entity.deactivate(principal.userId);

    // Save to database
    await this.eventTypeRepository.save(entity, principal);
  }
}
