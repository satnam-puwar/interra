import type { Principal } from '@intterra/authz';
import type { IEventTypeService } from '../../domain/interfaces/event-type-service';
import type { IEventTypeRepository } from '../../domain/repositories/event-type.repo';
import type { EventLogAuthorizationClient } from '../../infrastructure/authorization/authorization-client';
import type {
  EventType,
  CreateEventTypeRequest,
  EventTypeSearchCriteria,
  PaginatedResult,
} from '../../domain/entities/event-type.entity';

export class EventTypeService implements IEventTypeService {
  constructor(
    private eventTypeRepository: IEventTypeRepository,
    private authorizationClient: EventLogAuthorizationClient
  ) {}

  async createEventType(
    request: CreateEventTypeRequest,
    principal: Principal,
    tenantId?: string
  ): Promise<EventType> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(
      principal,
      'create',
      undefined,
      targetTenant
    );

    const eventTypeRequest = {
      ...request,
      tenantId: targetTenant,
      createdBy: principal.userId,
    };

    return await this.eventTypeRepository.create(eventTypeRequest, principal);
  }

  async getEventTypes(
    criteria: EventTypeSearchCriteria,
    principal: Principal,
    tenantId?: string
  ): Promise<PaginatedResult<EventType>> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(
      principal,
      'read',
      undefined,
      targetTenant
    );

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    return await this.eventTypeRepository.findMany(tenantScopedCriteria, principal);
  }

  async updateEventType(
    id: string,
    updates: Partial<EventType>,
    principal: Principal,
    tenantId?: string
  ): Promise<EventType> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(
      principal,
      'update',
      id,
      targetTenant
    );

    return await this.eventTypeRepository.update(id, updates, principal);
  }

  async deactivateEventType(
    id: string,
    principal: Principal,
    tenantId?: string
  ): Promise<void> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceEventTypeManagement(
      principal,
      'delete',
      id,
      targetTenant
    );

    return await this.eventTypeRepository.deactivate(id, principal);
  }
}