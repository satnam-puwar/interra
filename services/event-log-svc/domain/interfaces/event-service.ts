import type { Principal } from '@intterra/authz';
import type {
  EventLog,
  CreateEventLogRequest,
  EventSearchCriteria,
  PaginatedResult,
  AggregationCriteria,
  AggregationResult,
} from '../entities/event-log.entity';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface IEventService {
  getEvents(
    criteria: EventSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
    piiLevel?: 'masked' | 'partial' | 'decrypted',
  ): Promise<PaginatedResult<EventLog>>;

  getEventById(
    id: string,
    principal: Principal,
    tenantId?: UUID,
    piiLevel?: 'masked' | 'partial' | 'decrypted',
  ): Promise<EventLog | null>;

  getAggregations(
    criteria: AggregationCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<AggregationResult>;

  createEventLog(request: CreateEventLogRequest, principal: Principal): Promise<EventLog>;
}
