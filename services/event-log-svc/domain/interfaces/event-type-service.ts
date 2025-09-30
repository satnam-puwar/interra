import type { Principal } from '@intterra/authz';
import type {
  EventType,
  CreateEventTypeRequest,
  EventTypeSearchCriteria,
  PaginatedResult,
} from '../entities/event-type.entity';

export interface IEventTypeService {
  createEventType(
    request: CreateEventTypeRequest,
    principal: Principal,
    tenantId?: string
  ): Promise<EventType>;

  getEventTypes(
    criteria: EventTypeSearchCriteria,
    principal: Principal,
    tenantId?: string
  ): Promise<PaginatedResult<EventType>>;

  updateEventType(
    id: string,
    updates: Partial<EventType>,
    principal: Principal,
    tenantId?: string
  ): Promise<EventType>;

  deactivateEventType(
    id: string,
    principal: Principal,
    tenantId?: string
  ): Promise<void>;
}