import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';

import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '../entities/event-type.entity';

export interface IEventTypeService {
  createEventType(
    request: {
      tenantId: UUID;
      service: string;
      eventType: string;
      description: string;
      schemaVersion: string;
      jsonSchema?: Record<string, unknown>;
      createdBy: UUID;
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<EventType>;

  getEventTypes(
    criteria: EventTypeSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<PaginatedResult<EventType>>;

  updateEventType(
    id: UUID,
    updates: {
      description?: string;
      schemaVersion?: string;
      jsonSchema?: Record<string, unknown> | null;
    },
    principal: Principal,
    tenantId?: UUID,
  ): Promise<EventType>;

  deactivateEventType(id: UUID, principal: Principal, tenantId?: UUID): Promise<void>;
}
