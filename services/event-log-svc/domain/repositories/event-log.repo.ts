import type { Principal } from '@intterra/authz';
import type {
  EventLog,
  CreateEventLogRequest,
  EventSearchCriteria,
  PaginatedResult,
  AggregationCriteria,
  AggregationResult,
} from '../entities/event-log.entity';

export interface IEventLogRepository {
  create(request: CreateEventLogRequest, principal: Principal): Promise<EventLog>;
  findById(id: string, principal: Principal): Promise<EventLog | null>;
  findMany(criteria: EventSearchCriteria, principal: Principal): Promise<PaginatedResult<EventLog>>;
  aggregate(criteria: AggregationCriteria, principal: Principal): Promise<AggregationResult>;
}