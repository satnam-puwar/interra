import type { UUID } from '@intterra/shared-domain/value-objects';
import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '../entities/event-type.entity';

export interface IEventTypeRepository {
  save(entity: EventType): Promise<EventType>;
  findById(id: UUID, tenantId: UUID): Promise<EventType | null>;
  findMany(criteria: EventTypeSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventType>>;
}
