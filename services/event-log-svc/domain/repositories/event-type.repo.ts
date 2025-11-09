import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  EventType,
  EventTypeSearchCriteria,
  PaginatedResult,
  EventTypeAttributes,
} from '../entities/event-type.entity';
import type { EntityMetadata } from '@intterra/shared-domain/entities';

export interface IEventTypeRepository {
  create(attributes: EventTypeAttributes, metadata: EntityMetadata): Promise<EventType>;
  findById(id: UUID, tenantId: UUID): Promise<EventType | null>;
  findMany(criteria: EventTypeSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventType>>;
  update(id: UUID, updates: Partial<EventTypeAttributes>, tenantId: UUID, userId: UUID): Promise<EventType>;
  deactivate(id: UUID, tenantId: UUID, userId: UUID): Promise<void>;
}
