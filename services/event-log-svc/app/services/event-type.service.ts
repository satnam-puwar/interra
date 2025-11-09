import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '@domain/entities/event-type.entity';
import type { IEventLogAuthorizationClient, IEventTypeService } from '@domain/interfaces';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { Principal } from '@intterra/authz';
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

    const attributes = {
      tenantId: targetTenant,
      service: request.service,
      eventType: request.eventType,
      description: request.description,
      schemaVersion: request.schemaVersion,
      jsonSchema: request.jsonSchema ?? null,
      isActive: true,
    };

    const metadata = {
      createdBy: principal.userId,
      updatedBy: principal.userId,
    };

    return await this.eventTypeRepository.create(attributes, metadata);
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

    return await this.eventTypeRepository.update(id, updates, targetTenant, principal.userId);
  }

  async deactivateEventType(id: UUID, principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'delete', id.attributes.value, targetTenant);

    return await this.eventTypeRepository.deactivate(id, targetTenant, principal.userId);
  }
}
