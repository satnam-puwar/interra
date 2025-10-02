import type { Principal } from '@intterra/authz';
import { UUID } from '@intterra/shared-domain/value-objects';
import type {
  AggregationCriteria,
  AggregationResult,
  CreateEventLogRequest,
  EventLog,
  EventSearchCriteria,
  PaginatedResult,
} from '@domain/entities/event-log.entity';
import type { IEventService } from '@domain/interfaces/event-service';
import type { IEventLogRepository } from '@domain/repositories/event-log.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';

export class EventService implements IEventService {
  constructor(
    private readonly eventLogRepository: IEventLogRepository,
    private readonly authorizationClient: EventLogAuthorizationClient,
  ) {}

  async getEvents(
    criteria: EventSearchCriteria,
    principal: Principal,
    tenantId?: UUID,
    piiLevel: 'masked' | 'partial' | 'decrypted' = 'masked',
  ): Promise<PaginatedResult<EventLog>> {
    const targetTenant = tenantId ?? principal.tenantId;

    // Enforce authorization
    await this.authorizationClient.enforceEventRead(principal, undefined, targetTenant);

    // Ensure tenant isolation
    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant.attributes.value,
    };

    const events = await this.eventLogRepository.findMany(tenantScopedCriteria, targetTenant);

    // Apply PII handling (simplified for now - full implementation would include decryption logic)
    const processedEvents = events.data.map(event =>
      EventService.applyPIIHandling(event, piiLevel),
    );

    return {
      ...events,
      data: processedEvents,
    };
  }

  async getEventById(
    id: string,
    principal: Principal,
    tenantId?: UUID,
    piiLevel: 'masked' | 'partial' | 'decrypted' = 'masked',
  ): Promise<EventLog | null> {
    const targetTenant = tenantId ?? principal.tenantId;

    // Enforce fine-grained authorization for specific event
    await this.authorizationClient.enforceEventRead(principal, id, targetTenant);

    const event = await this.eventLogRepository.findById(id, targetTenant);

    if (!event) {
      return null;
    }

    // Apply PII handling
    return EventService.applyPIIHandling(event, piiLevel);
  }

  async getAggregations(
    criteria: AggregationCriteria,
    principal: Principal,
    tenantId?: UUID,
  ): Promise<AggregationResult> {
    const targetTenant = tenantId ?? principal.tenantId;

    await this.authorizationClient.enforceAggregateAccess(principal, targetTenant);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant.attributes.value,
    };

    return await this.eventLogRepository.aggregate(tenantScopedCriteria, targetTenant);
  }

  async createEventLog(request: CreateEventLogRequest, principal: Principal): Promise<EventLog> {
    await this.authorizationClient.enforceEventCreate(principal, new UUID(request.tenantId));

    // For event creation, always use the principal's tenant unless explicitly authorized
    // for cross-tenant operations
    const eventLogRequest = {
      ...request,
      tenantId: principal.tenantId.attributes.value,
    };

    return await this.eventLogRepository.create(eventLogRequest);
  }

  private static applyPIIHandling(event: EventLog, piiLevel: string): EventLog {
    if (!event.piiClassification || piiLevel === 'masked') {
      return EventService.maskPIIFields(event);
    }

    // For now, just return the event as-is for partial/decrypted levels
    // Full implementation would include decryption logic
    return event;
  }

  private static maskPIIFields(event: EventLog): EventLog {
    const maskedEventData = { ...event.eventData };

    if (event.piiClassification) {
      for (const piiField of event.piiClassification) {
        if (maskedEventData[piiField.field] !== undefined) {
          maskedEventData[piiField.field] = EventService.applyMasking(
            maskedEventData[piiField.field] as string,
            piiField.maskingStrategy,
          );
        }
      }
    }

    return {
      ...event,
      eventData: maskedEventData,
    };
  }

  private static applyMasking(value: string, strategy: string): string {
    switch (strategy) {
      case 'hash':
        return `***${value.slice(-4)}`;
      case 'redact':
        return '[REDACTED]';
      case 'tokenize':
        return `TOKEN_${Buffer.from(value).toString('base64').slice(0, 8)}`;
      case 'anonymize':
        return '[ANONYMIZED]';
      default:
        return '[MASKED]';
    }
  }
}
