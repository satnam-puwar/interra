/**
 * Strongly typed Event wrapper for event-log-svc publishing.
 * Provides type safety for event details across services.
 */
import { BadValueError } from '@intterra/errors';
import type { UUID } from '@intterra/shared-domain/value-objects';

/**
 * Base event interface that wraps strongly-typed event details.
 * @template T The type of the event details object
 */
export interface EventLog<T extends Record<string, unknown> = Record<string, unknown>> extends Record<string, unknown> {
  /** UUID string of the user who triggered the event */
  userId: string;
  /** UUID string of the tenant the event belongs to */
  tenantId: string;
  /** Service name that generated the event (e.g., 'identity-svc', 'incident-svc') */
  service: string;
  /** Event type identifier (e.g., 'user.login', 'incident.created') */
  eventType: string;
  /** Strongly-typed event details/payload (optional) */
  eventData?: T;
  /** Optional correlation ID for tracing related events */
  correlationId?: string;
  /** Optional session ID */
  sessionId?: string;
  /** Optional IP address of the user */
  ipAddress?: string;
  /** Optional user agent string */
  userAgent?: string;
  /** ISO 8601 timestamp when the event occurred */
  occurredAt: string;
}

/**
 * Builder class for creating strongly-typed events with a fluent API.
 * @template T The type of the event details object
 */
export class EventBuilder<T extends Record<string, unknown> = Record<string, unknown>> {
  private userId?: string;
  private tenantId?: string;
  private service?: string;
  private eventType?: string;
  private eventData?: T;
  private correlationId?: string;
  private sessionId?: string;
  private ipAddress?: string;
  private userAgent?: string;
  private occurredAt?: string;

  /**
   * Set the user ID who triggered the event
   */
  withUserId(userId: string | UUID): this {
    this.userId = typeof userId === 'string' ? userId : userId.attributes.value;
    return this;
  }

  /**
   * Set the tenant ID the event belongs to
   */
  withTenantId(tenantId: string | UUID): this {
    this.tenantId = typeof tenantId === 'string' ? tenantId : tenantId.attributes.value;
    return this;
  }

  /**
   * Set the service name that generated the event
   */
  withService(service: string): this {
    this.service = service;
    return this;
  }

  /**
   * Set the event type identifier
   */
  withEventType(eventType: string): this {
    this.eventType = eventType;
    return this;
  }

  /**
   * Set the strongly-typed event details
   */
  withEventData(eventData: T): this {
    this.eventData = eventData;
    return this;
  }

  /**
   * Set an optional correlation ID for tracing
   */
  withCorrelationId(correlationId: string): this {
    this.correlationId = correlationId;
    return this;
  }

  /**
   * Set an optional session ID
   */
  withSessionId(sessionId: string): this {
    this.sessionId = sessionId;
    return this;
  }

  /**
   * Set an optional IP address
   */
  withIpAddress(ipAddress: string): this {
    this.ipAddress = ipAddress;
    return this;
  }

  /**
   * Set an optional user agent string
   */
  withUserAgent(userAgent: string): this {
    this.userAgent = userAgent;
    return this;
  }

  /**
   * Set the timestamp when the event occurred.
   * Defaults to current time if not set.
   */
  withOccurredAt(occurredAt: string): this {
    this.occurredAt = occurredAt;
    return this;
  }

  /**
   * Build the event object.
   * Throws an error if required fields are missing.
   */
  build(): EventLog<T> {
    if (this.userId === undefined) {
      throw new BadValueError('userId is required');
    }
    if (this.tenantId === undefined) {
      throw new BadValueError('tenantId is required');
    }
    if (this.service === undefined || this.service === '') {
      throw new BadValueError('service is required');
    }
    if (this.eventType === undefined || this.eventType === '') {
      throw new BadValueError('eventType is required');
    }

    const event: EventLog<T> = {
      userId: this.userId,
      tenantId: this.tenantId,
      service: this.service,
      eventType: this.eventType,
      occurredAt: this.occurredAt ?? new Date().toISOString(),
    };

    if (this.eventData !== undefined) {
      event.eventData = this.eventData;
    }
    if (this.correlationId !== undefined) {
      event.correlationId = this.correlationId;
    }
    if (this.sessionId !== undefined) {
      event.sessionId = this.sessionId;
    }
    if (this.ipAddress !== undefined) {
      event.ipAddress = this.ipAddress;
    }
    if (this.userAgent !== undefined) {
      event.userAgent = this.userAgent;
    }

    return event;
  }
}

/**
 * Context parameters extracted from the request.
 * These are typically derived from authentication, headers, and request metadata.
 */
export interface EventContext {
  /** UUID string of the user who triggered the event (required) */
  userId: string | UUID;
  /** UUID string of the tenant the event belongs to (required) */
  tenantId: string | UUID;
  /** Service name that generated the event (required) */
  service: string;
  /** Optional correlation ID for tracing related events */
  correlationId?: string | undefined;
  /** Optional session ID */
  sessionId?: string | undefined;
  /** Optional IP address of the user */
  ipAddress?: string | undefined;
  /** Optional user agent string */
  userAgent?: string | undefined;
  /** ISO 8601 timestamp when the event occurred (defaults to current time) */
  occurredAt?: string;
}

/**
 * Event-specific parameters.
 * These define what the event is and any associated data.
 * @template T The type of the event details object
 */
export interface EventDetails<T extends Record<string, unknown> = Record<string, unknown>> {
  /** Event type identifier (required) */
  eventType: string;
  /** Strongly-typed event details/payload (optional) */
  eventData?: T;
}

/**
 * Factory function to create an event builder with type inference.
 * Use this for a fluent builder pattern.
 *
 * @example
 * const event = createEvent<UserLoginData>()
 *   .withUserId('user-123')
 *   .withTenantId('tenant-456')
 *   .withService('identity-svc')
 *   .withEventType('user.login')
 *   .withEventData({ loginMethod: 'password', successful: true })
 *   .build();
 */
export function createEvent<T extends Record<string, unknown> = Record<string, unknown>>(): EventBuilder<T> {
  return new EventBuilder<T>();
}

/**
 * Create an event from context and event details.
 * Separates request context from event-specific information.
 *
 * @param context - Event context (userId, tenantId, service, etc.)
 * @param details - Event details (eventType, eventData)
 * @returns A fully constructed Event object
 *
 * @example
 * // Extract context from request
 * const context = extractEventPublishContext(request, 'identity-svc');
 *
 * // Create event with context and details
 * const event = buildEvent(context, {
 *   eventType: 'user.login',
 *   eventData: { loginMethod: 'password', successful: true },
 * });
 *
 * @example
 * // Event without data
 * const event = buildEvent(context, {
 *   eventType: 'user.logout',
 * });
 */
export function buildEvent<T extends Record<string, unknown> = Record<string, unknown>>(
  context: EventContext,
  details: EventDetails<T>,
): EventLog<T> {
  const event: EventLog<T> = {
    userId: typeof context.userId === 'string' ? context.userId : context.userId.attributes.value,
    tenantId: typeof context.tenantId === 'string' ? context.tenantId : context.tenantId.attributes.value,
    service: context.service,
    eventType: details.eventType,
    occurredAt: context.occurredAt ?? new Date().toISOString(),
  };

  if (details.eventData !== undefined) {
    event.eventData = details.eventData;
  }
  if (context.correlationId !== undefined) {
    event.correlationId = context.correlationId;
  }
  if (context.sessionId !== undefined) {
    event.sessionId = context.sessionId;
  }
  if (context.ipAddress !== undefined) {
    event.ipAddress = context.ipAddress;
  }
  if (context.userAgent !== undefined) {
    event.userAgent = context.userAgent;
  }

  return event;
}
