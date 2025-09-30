import type { Principal } from '@intterra/authz';
import type {
  EventType,
  CreateEventTypeRequest,
  EventTypeSearchCriteria,
  PaginatedResult,
} from '../entities/event-type.entity';

export interface IEventTypeRepository {
  create(request: CreateEventTypeRequest, principal: Principal): Promise<EventType>;
  findById(id: string, principal: Principal): Promise<EventType | null>;
  findMany(criteria: EventTypeSearchCriteria, principal: Principal): Promise<PaginatedResult<EventType>>;
  update(id: string, updates: Partial<EventType>, principal: Principal): Promise<EventType>;
  deactivate(id: string, principal: Principal): Promise<void>;
}