import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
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

    return await this.eventTypeRepository.create(eventTypeRequest);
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

    // Create UUID object for repository call
    const tenantUuid = new UUID(targetTenant);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    return await this.eventTypeRepository.findMany(tenantScopedCriteria, tenantUuid);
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

    // Create UUID objects for repository call
    const tenantUuid = new UUID(targetTenant);
    const userUuid = new UUID(principal.userId);

    return await this.eventTypeRepository.update(id, updates, tenantUuid, userUuid);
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

    // Create UUID objects for repository call
    const tenantUuid = new UUID(targetTenant);
    const userUuid = new UUID(principal.userId);

    return await this.eventTypeRepository.deactivate(id, tenantUuid, userUuid);
  }
}