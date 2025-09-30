import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  EventType,
  CreateEventTypeRequest,
  EventTypeSearchCriteria,
  PaginatedResult,
} from '../entities/event-type.entity';

export interface IEventTypeRepository {
  create(request: CreateEventTypeRequest): Promise<EventType>;
  findById(id: string, tenantId: UUID): Promise<EventType | null>;
  findMany(criteria: EventTypeSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventType>>;
  update(id: string, updates: Partial<EventType>, tenantId: UUID, userId: UUID): Promise<EventType>;
  deactivate(id: string, tenantId: UUID, userId: UUID): Promise<void>;
}
