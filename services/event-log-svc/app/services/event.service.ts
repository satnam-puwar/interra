import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IEventService } from '../../domain/interfaces/event-service';
import type { IEventLogRepository } from '../../domain/repositories/event-log.repo';
import type { EventLogAuthorizationClient } from '../../infrastructure/authorization/authorization-client';
import type {
  EventLog,
  CreateEventLogRequest,
  EventSearchCriteria,
  PaginatedResult,
  AggregationCriteria,
  AggregationResult,
} from '../../domain/entities/event-log.entity';

export class EventService implements IEventService {
  constructor(
    private eventLogRepository: IEventLogRepository,
    private authorizationClient: EventLogAuthorizationClient
  ) {}

  async getEvents(
    criteria: EventSearchCriteria,
    principal: Principal,
    tenantId?: string,
    piiLevel: 'masked' | 'partial' | 'decrypted' = 'masked'
  ): Promise<PaginatedResult<EventLog>> {
    const targetTenant = tenantId || principal.tenantId;

    // Enforce authorization
    await this.authorizationClient.enforceEventRead(principal, undefined, targetTenant);

    // Create UUID object for repository call
    const tenantUuid = new UUID(targetTenant);

    // Ensure tenant isolation
    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    const events = await this.eventLogRepository.findMany(tenantScopedCriteria, tenantUuid);

    // Apply PII handling (simplified for now - full implementation would include decryption logic)
    const processedEvents = events.data.map(event => this.applyPIIHandling(event, piiLevel));

    return {
      ...events,
      data: processedEvents,
    };
  }

  async getEventById(
    id: string,
    principal: Principal,
    tenantId?: string,
    piiLevel: 'masked' | 'partial' | 'decrypted' = 'masked'
  ): Promise<EventLog | null> {
    const targetTenant = tenantId || principal.tenantId;

    // Enforce fine-grained authorization for specific event
    await this.authorizationClient.enforceEventRead(principal, id, targetTenant);

    // Create UUID object for repository call
    const tenantUuid = new UUID(targetTenant);

    const event = await this.eventLogRepository.findById(id, tenantUuid);

    if (!event) {
      return null;
    }

    // Apply PII handling
    return this.applyPIIHandling(event, piiLevel);
  }

  async getAggregations(
    criteria: AggregationCriteria,
    principal: Principal,
    tenantId?: string
  ): Promise<AggregationResult> {
    const targetTenant = tenantId || principal.tenantId;

    await this.authorizationClient.enforceAggregateAccess(principal, targetTenant);

    // Create UUID object for repository call
    const tenantUuid = new UUID(targetTenant);

    const tenantScopedCriteria = {
      ...criteria,
      tenantId: targetTenant,
    };

    return await this.eventLogRepository.aggregate(tenantScopedCriteria, tenantUuid);
  }

  async createEventLog(
    request: CreateEventLogRequest,
    principal: Principal
  ): Promise<EventLog> {
    // For event creation, always use the principal's tenant unless explicitly authorized
    // for cross-tenant operations
    const eventLogRequest = {
      ...request,
      tenantId: principal.tenantId,
    };

    return await this.eventLogRepository.create(eventLogRequest);
  }

  private applyPIIHandling(event: EventLog, piiLevel: string): EventLog {
    if (!event.piiClassification || piiLevel === 'masked') {
      return this.maskPIIFields(event);
    }

    // For now, just return the event as-is for partial/decrypted levels
    // Full implementation would include decryption logic
    return event;
  }

  private maskPIIFields(event: EventLog): EventLog {
    const maskedEventData = { ...event.eventData };

    if (event.piiClassification) {
      for (const piiField of event.piiClassification) {
        if (maskedEventData[piiField.field]) {
          maskedEventData[piiField.field] = this.applyMasking(
            maskedEventData[piiField.field] as string,
            piiField.maskingStrategy
          );
        }
      }
    }

    return {
      ...event,
      eventData: maskedEventData,
    };
  }

  private applyMasking(value: string, strategy: string): string {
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