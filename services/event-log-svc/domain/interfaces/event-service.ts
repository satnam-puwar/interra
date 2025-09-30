import type { Principal } from '@intterra/authz';
import type {
  EventLog,
  CreateEventLogRequest,
  EventSearchCriteria,
  PaginatedResult,
  AggregationCriteria,
  AggregationResult,
} from '../entities/event-log.entity';

export interface IEventService {
  getEvents(
    criteria: EventSearchCriteria,
    principal: Principal,
    tenantId?: string,
    piiLevel?: 'masked' | 'partial' | 'decrypted'
  ): Promise<PaginatedResult<EventLog>>;

  getEventById(
    id: string,
    principal: Principal,
    tenantId?: string,
    piiLevel?: 'masked' | 'partial' | 'decrypted'
  ): Promise<EventLog | null>;

  getAggregations(
    criteria: AggregationCriteria,
    principal: Principal,
    tenantId?: string
  ): Promise<AggregationResult>;

  createEventLog(
    request: CreateEventLogRequest,
    principal: Principal
  ): Promise<EventLog>;
}