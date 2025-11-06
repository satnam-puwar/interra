import type {
  CreateEventTypeRequest,
  EventType,
  EventTypeSearchCriteria,
  PaginatedResult,
} from '@domain/entities/event-type.entity';
import type { IEventLogAuthorizationClient, IEventTypeService } from '@domain/interfaces';
import type { IEventTypeRepository } from '@domain/repositories/event-type.repo';
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

export class EventTypeService implements IEventTypeService {
  constructor(
    private readonly eventTypeRepository: IEventTypeRepository,
    private readonly authorizationClient: IEventLogAuthorizationClient,
  ) {}

  async createEventType(request: CreateEventTypeRequest, principal: Principal, tenantId?: UUID): Promise<EventType> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'create', undefined, targetTenant);

    const eventTypeRequest = {
      ...request,
      tenantId: targetTenant.attributes.value,
      createdBy: principal.userId.attributes.value,
    };

    return await this.eventTypeRepository.create(eventTypeRequest);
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
      tenantId: targetTenant.attributes.value,
    };

    return await this.eventTypeRepository.findMany(tenantScopedCriteria, targetTenant);
  }

  async updateEventType(
    id: string,
    updates: Partial<EventType>,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<EventType> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'update', id, targetTenant);

    return await this.eventTypeRepository.update(id, updates, targetTenant, principal.userId);
  }

  async deactivateEventType(id: string, principal: Principal, tenantId?: UUID): Promise<void> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(principal, 'delete', id, targetTenant);

    return await this.eventTypeRepository.deactivate(id, targetTenant, principal.userId);
  }
}
