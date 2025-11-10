import type { UUID } from '@intterra/shared-domain/value-objects';
import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '../entities/event-type.entity';
import type { Principal } from '@intterra/authz';

export interface IEventTypeRepository {
  save(entity: EventType, principal: Principal): Promise<EventType>;
  findById(id: UUID, tenantId: UUID): Promise<EventType | null>;
  findMany(criteria: EventTypeSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventType>>;
}
