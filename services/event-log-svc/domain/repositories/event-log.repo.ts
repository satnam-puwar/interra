import type { UUID } from '@intterra/shared-domain/value-objects';
import type {
  EventLog,
  CreateEventLogRequest,
  EventSearchCriteria,
  PaginatedResult,
  AggregationCriteria,
  AggregationResult,
} from '../entities/event-log.entity';

export interface IEventLogRepository {
  create(request: CreateEventLogRequest): Promise<EventLog>;
  findById(id: string, tenantId: UUID): Promise<EventLog | null>;
  findMany(criteria: EventSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventLog>>;
  aggregate(criteria: AggregationCriteria, tenantId: UUID): Promise<AggregationResult>;
}
