import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

import type {
  CreateEventTypeRequest,
  EventType,
  EventTypeSearchCriteria,
  PaginatedResult,
} from '../entities/event-type.entity';

export interface IEventTypeService {
  createEventType(
    request: CreateEventTypeRequest,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<EventType>;

  getEventTypes(
    criteria: EventTypeSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedResult<EventType>>;

  updateEventType(
    id: string,
    updates: Partial<EventType>,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<EventType>;

  deactivateEventType(id: string, principal: Principal, tenantId?: UUID): Promise<void>;
}
