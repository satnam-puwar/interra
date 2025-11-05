# @intterra/event-log

Event Log Client for publishing events to the event-log-svc via Azure Service Bus.

## Features

- 🔒 **Strongly-typed events** - Generic `Event<T>` type for type-safe event details
- 🔌 **Azure Service Bus integration** - Production-ready publisher implementation
- 🧪 **Mock publisher** - Built-in mock for testing without external dependencies
- ⚙️ **Environment-based configuration** - Type-safe configuration loading
- 🔄 **Automatic retries** - Configurable retry logic with exponential backoff
- 📦 **Batch publishing** - Support for publishing multiple events efficiently

## Installation

This package is part of the Horizon Platform monorepo and is installed automatically when you use pnpm workspace dependencies.

```json
{
  "dependencies": {
    "@intterra/event-log": "workspace:*"
  }
}
```

Then run:

```bash
pnpm install
```

## Configuration

### Environment Variables

Add these environment variables to your service:

```bash
# Required when EVENT_LOG_ENABLED=true
EVENT_LOG_SERVICE_BUS_CONNECTION_STRING=Endpoint=sb://...

# Optional configuration
EVENT_LOG_SERVICE_BUS_TOPIC_NAME=eventlog.createLogRequest  # Default: eventlog.createLogRequest
EVENT_LOG_ENABLED=true                                      # Default: true
EVENT_LOG_MAX_RETRIES=3                                     # Default: 3
EVENT_LOG_RETRY_DELAY_MS=1000                               # Default: 1000
EVENT_LOG_MAX_RETRY_DELAY_MS=30000                          # Default: 30000
EVENT_LOG_BATCH_ENABLED=false                               # Default: false
EVENT_LOG_BATCH_MAX_SIZE=100                                # Default: 100
EVENT_LOG_BATCH_MAX_WAIT_MS=5000                            # Default: 5000
```

### Load Configuration

```typescript
import { getEventLogClientConfig } from '@intterra/event-log';

const config = getEventLogClientConfig();
```

## Usage

### UUID Value Objects

This library uses **UUID value objects** from `@intterra/shared-domain/value-objects` for `userId` and `tenantId` fields. This provides:

- ✅ **Type safety** - UUID validation at construction time
- ✅ **Domain modeling** - Proper value object instead of primitive strings
- ✅ **Consistency** - Same UUID type used across the platform

When using **`extractEventContext()`** with Fastify, UUID objects are automatically extracted from `request.principal.userId` and `request.resolvedTenantId`:

```typescript
import { extractEventContext, buildEvent } from '@intterra/event-log';

// UUID objects automatically extracted from authenticated request
const context = extractEventContext(request, 'identity-svc');

// context.userId and context.tenantId are UUID objects
const event = buildEvent(context, {
  eventType: 'user.login',
  eventData: { method: 'password' },
});
```

When using the **builder pattern**, pass UUID objects directly:

```typescript
import { createEvent } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';

const event = createEvent()
  .withUserId(new UUID('123e4567-e89b-12d3-a456-426614174000'))
  .withTenantId(new UUID('123e4567-e89b-12d3-a456-426614174001'))
  .withService('identity-svc')
  .withEventType('user.login')
  .build();
```

### Two Ways to Create Events

The library provides two approaches for creating events:

#### 1. Context + Details Pattern (Recommended)

Use `buildEvent()` with context and details. Extract context once from the request and reuse it for multiple events:

```typescript
import { buildEvent, extractEventContext } from '@intterra/event-log';

interface UserLoginData {
  loginMethod: string;
  successful: boolean;
  attemptCount: number;
}

// Extract context from Fastify request (contains UUID objects)
const context = extractEventContext(request, 'identity-svc');

// Create event with context and details
const event = buildEvent<UserLoginData>(context, {
  eventType: 'user.login',
  eventData: {
    loginMethod: 'password',
    successful: true,
    attemptCount: 1,
  },
});
```

#### 2. Fluent Builder Pattern (Flexible)

Use `createEvent()` for a fluent API. This is useful when you need to conditionally add fields:

```typescript
import { createEvent } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';

const event = createEvent<UserLoginData>()
  .withUserId(new UUID('123e4567-e89b-12d3-a456-426614174000'))
  .withTenantId(new UUID('123e4567-e89b-12d3-a456-426614174001'))
  .withService('identity-svc')
  .withEventType('user.login')
  .withEventData({
    loginMethod: 'password',
    successful: true,
    attemptCount: 1,
  })
  .withIpAddress('192.168.1.1')
  .withUserAgent('Mozilla/5.0...')
  .build();
```

**Recommendation**: Use the context + details pattern (option 1) with `extractEventContext()` for most use cases. It's more concise and encourages context reuse.

### Basic Event Publishing

```typescript
import {
  createEventLogPublisher,
  getEventLogClientConfig,
  buildEvent,
  extractEventContext,
} from '@intterra/event-log';

// Load configuration from environment
const config = getEventLogClientConfig();

// Create publisher instance
const publisher = createEventLogPublisher(config);

// Define your event data type
interface UserLoginData {
  loginMethod: string;
  successful: boolean;
  attemptCount: number;
}

// Extract context from request (or create manually)
const context = extractEventContext(request, 'identity-svc');

// Create event with context and details
const event = buildEvent<UserLoginData>(context, {
  eventType: 'user.login',
  eventData: {
    loginMethod: 'password',
    successful: true,
    attemptCount: 1,
  },
});

// Publish the event
const result = await publisher.publish(event);

if (result.success) {
  console.log('Event published successfully');
} else {
  console.error('Failed to publish event:', result.error);
}

// Clean up when shutting down
await publisher.close();
```

### Reusing Context for Multiple Events

Extract context once and reuse it to publish multiple related events:

```typescript
import { buildEvent, extractEventContext } from '@intterra/event-log';

// Extract context once from your request
const context = extractEventContext(request, 'identity-svc');

// Create multiple events with the same context
const loginEvent = buildEvent(context, {
  eventType: 'user.login',
  eventData: { method: 'password', successful: true },
});

const profileEvent = buildEvent(context, {
  eventType: 'profile.viewed',
  eventData: { section: 'personal-info' },
});

// Publish events
await publisher.publish(loginEvent);
await publisher.publish(profileEvent);
```

### Fastify Integration Helper

The `extractEventContext()` helper extracts event context from Fastify requests:

```typescript
import { extractEventContext, buildEvent } from '@intterra/event-log';

// Usage in route handler
fastify.post('/login', async (request, reply) => {
  const context = extractEventContext(request, 'identity-svc');

  // ... perform login logic ...

  const event = buildEvent(context, {
    eventType: 'user.login',
    eventData: { method: 'password', successful: true },
  });

  await publisher.publish(event);
});
```

### Events Without Data Payload

Some events don't require event data (e.g., logout, session expiry):

```typescript
const context = extractEventContext(request, 'identity-svc');

// Simple logout event (no data)
const logoutEvent = buildEvent(context, {
  eventType: 'user.logout',
});

// Session expired event (no data)
const sessionExpiredEvent = buildEvent(context, {
  eventType: 'session.expired',
});

await publisher.publish(logoutEvent);
await publisher.publish(sessionExpiredEvent);
```

### Batch Publishing

Publish multiple events efficiently with batch operations:

```typescript
const context = extractEventContext(request, 'incident-svc');

// Create multiple related events
const events = [
  buildEvent(context, {
    eventType: 'incident.created',
    eventData: { incidentId: 'inc-123', severity: 'high' },
  }),
  buildEvent(context, {
    eventType: 'notification.sent',
    eventData: { channel: 'email', recipients: 5 },
  }),
  buildEvent(context, {
    eventType: 'audit.logged',
    eventData: { action: 'create_incident' },
  }),
];

// Publish all at once
const results = await publisher.publishBatch(events);

results.forEach((result, index) => {
  if (!result.success) {
    console.error(`Event ${index} failed:`, result.error);
  }
});
```

## Real-World Examples

### Authentication Flow with Multiple Events

```typescript
fastify.post<{
  Body: { email: string; password: string };
}>('/auth/login', async (request, reply) => {
  const context = extractEventContext(request, 'identity-svc');

  try {
    const user = await authenticateUser(request.body.email, request.body.password);

    // Publish successful login event
    await publisher.publish(
      buildEvent(context, {
        eventType: 'user.login.success',
        eventData: {
          loginMethod: 'password',
          userId: user.id,
          email: user.email,
        },
      }),
    );

    // Also publish session created event (reusing same context)
    await publisher.publish(
      buildEvent(context, {
        eventType: 'session.created',
        eventData: {
          sessionId: user.sessionId,
          expiresAt: user.sessionExpiresAt,
        },
      }),
    );

    return reply.code(200).send({ success: true, user });
  } catch (error) {
    // Publish failed login event
    await publisher.publish(
      buildEvent(context, {
        eventType: 'user.login.failed',
        eventData: {
          loginMethod: 'password',
          email: request.body.email,
          reason: error.message,
        },
      }),
    );

    return reply.code(401).send({ success: false, error: 'Invalid credentials' });
  }
});
```

### Conditional Event Publishing

```typescript
fastify.post<{
  Body: { title: string; description: string; severity: string };
}>('/incidents', async (request, reply) => {
  const context = extractEventContext(request, 'incident-svc');

  const incident = await createIncident(request.body);

  // Always publish creation event
  const events = [
    buildEvent(context, {
      eventType: 'incident.created',
      eventData: {
        incidentId: incident.id,
        title: incident.title,
        severity: incident.severity,
      },
    }),
  ];

  // Conditionally add high-severity alert
  if (incident.severity === 'high' || incident.severity === 'critical') {
    events.push(
      buildEvent(context, {
        eventType: 'alert.raised',
        eventData: {
          alertType: 'high_severity_incident',
          incidentId: incident.id,
          severity: incident.severity,
        },
      }),
    );
  }

  await publisher.publishBatch(events);

  return reply.code(201).send({ incident });
});
```

### Background Jobs and System Events

For background jobs or system events, create context manually with the system UUID:

```typescript
import { UUID } from '@intterra/shared-domain/value-objects';

// System UUID for background jobs and automated processes
const SYSTEM_UUID = new UUID('00000000-0000-0000-0000-000000000000');

async function processRetentionPolicyJob() {
  const context = {
    userId: SYSTEM_UUID,
    tenantId: SYSTEM_UUID,
    service: 'event-log-svc',
  };

  const deletedCount = await deleteExpiredEvents();

  await publisher.publish(
    buildEvent(context, {
      eventType: 'retention.applied',
      eventData: {
        deletedCount,
        timestamp: new Date().toISOString(),
      },
    }),
  );
}
```

### Simple Logout Handler

```typescript
fastify.post('/auth/logout', async (request, reply) => {
  const context = extractEventContext(request, 'identity-svc');

  await terminateSession(request.session.id);

  // Logout events typically don't need eventData
  await publisher.publish(
    buildEvent(context, {
      eventType: 'user.logout',
    }),
  );

  return reply.code(200).send({ success: true });
});
```

## Fastify Plugin Setup

Register the event log publisher as a Fastify plugin for easy access across all routes:

```typescript
import Fastify from 'fastify';
import {
  createEventLogPublisher,
  getEventLogClientConfig,
  type IEventLogPublisher,
} from '@intterra/event-log';

declare module 'fastify' {
  interface FastifyInstance {
    eventLogPublisher: IEventLogPublisher;
  }
}

const fastify = Fastify();

// Register as a plugin
async function eventLogPlugin(fastify: FastifyInstance) {
  const config = getEventLogClientConfig();
  const publisher = createEventLogPublisher(config);

  fastify.decorate('eventLogPublisher', publisher);

  // Clean up on shutdown
  fastify.addHook('onClose', async () => {
    await publisher.close();
  });
}

fastify.register(eventLogPlugin);

// Use in routes
fastify.post('/users/:id/actions', async (request, reply) => {
  const context = extractEventContext(request, 'my-service');

  await fastify.eventLogPublisher.publish(
    buildEvent(context, {
      eventType: 'user.action',
      eventData: { action: 'button-clicked' },
    }),
  );

  return { success: true };
});

await fastify.listen({ port: 3000 });
```

## Advanced Usage

### Conditional Event Building with Builder Pattern

When you need to conditionally add optional fields, use the builder pattern:

```typescript
import { createEvent } from '@intterra/event-log';
import type { UUID } from '@intterra/shared-domain/value-objects';

interface UserLoginData {
  loginMethod: 'password' | 'oauth' | 'sso';
  successful: boolean;
  failureReason?: string;
  attemptCount: number;
}

function publishLoginEvent(
  userId: UUID,
  tenantId: UUID,
  successful: boolean,
  includeMetadata: boolean,
  ipAddress?: string,
  userAgent?: string,
) {
  const builder = createEvent<UserLoginData>()
    .withUserId(userId)
    .withTenantId(tenantId)
    .withService('identity-svc')
    .withEventType('user.login')
    .withEventData({
      loginMethod: 'password',
      successful,
      failureReason: successful ? undefined : 'Invalid credentials',
      attemptCount: 1,
    });

  // Conditionally add metadata
  if (includeMetadata) {
    if (ipAddress) {
      builder.withIpAddress(ipAddress);
    }
    if (userAgent) {
      builder.withUserAgent(userAgent);
    }
  }

  return builder.build();
}
```

### Handling Publish Errors

```typescript
import { buildEvent } from '@intterra/event-log';

// Option 1: Log errors but don't fail the request
const result = await publisher.publish(event);
if (!result.success) {
  console.error('Failed to publish event:', result.error);
  // Continue processing...
}

// Option 2: Retry with different configuration
async function publishWithRetry(event: Event<unknown>, maxAttempts = 3) {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await publisher.publish(event);
    if (result.success) {
      return result;
    }
    if (attempt < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
    }
  }
  throw new Error('Failed to publish event after all retries');
}
```

### Testing with Mock Publisher

```typescript
import { MockEventLogPublisher, buildEvent } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';
import { describe, it, expect, beforeEach } from 'vitest';

describe('UserService', () => {
  let mockPublisher: MockEventLogPublisher;

  beforeEach(() => {
    mockPublisher = new MockEventLogPublisher();
  });

  it('should publish user creation event', async () => {
    interface UserCreatedData {
      email: string;
      role: string;
    }

    // Create test context
    const context = {
      userId: new UUID(),
      tenantId: new UUID(),
      service: 'identity-svc',
    };

    const event = buildEvent<UserCreatedData>(context, {
      eventType: 'user.created',
      eventData: {
        email: 'test@example.com',
        role: 'admin',
      },
    });

    const result = await mockPublisher.publish(event);

    expect(result.success).toBe(true);
    expect(mockPublisher.getEventCount()).toBe(1);

    const publishedEvents = mockPublisher.getEventsByType('user.created');
    expect(publishedEvents).toHaveLength(1);
    expect(publishedEvents[0].eventData).toEqual({
      email: 'test@example.com',
      role: 'admin',
    });
  });

  it('should simulate publish failures', async () => {
    mockPublisher.setFailure(true, 'Service Bus unavailable');

    const context = {
      userId: new UUID(),
      tenantId: new UUID(),
      service: 'test-svc',
    };

    const event = buildEvent<{ test: string }>(context, {
      eventType: 'test.event',
      eventData: { test: 'data' },
    });

    const result = await mockPublisher.publish(event);

    expect(result.success).toBe(false);
    expect(result.error).toBe('Service Bus unavailable');
  });
});
```

## Common Event Types

Define reusable event types in your service:

```typescript
// types/events.ts
export interface UserLoginData {
  loginMethod: 'password' | 'oauth' | 'sso';
  successful: boolean;
  failureReason?: string;
}

export interface UserLogoutData {
  sessionDurationSeconds: number;
}

export interface IncidentCreatedData {
  incidentId: string;
  incidentType: string;
  priority: number;
  location?: {
    latitude: number;
    longitude: number;
  };
}

export interface DataExportRequestData {
  exportType: string;
  format: 'csv' | 'json' | 'pdf';
  dateRange: {
    start: string;
    end: string;
  };
  recordCount: number;
}
```

Then use them with full type safety:

```typescript
import { buildEvent, extractEventContext } from '@intterra/event-log';
import type { UserLoginData } from './types/events';

// Extract context from Fastify request
const context = extractEventContext(request, 'identity-svc');

// Type-safe event creation
const event = buildEvent<UserLoginData>(context, {
  eventType: 'user.login',
  eventData: {
    loginMethod: 'password', // Type-checked!
    successful: true,
  },
});
```

## API Reference

### Event<T>

Generic event interface with strongly-typed event data.

```typescript
import type { UUID } from '@intterra/shared-domain/value-objects';

interface Event<T extends Record<string, unknown>> {
  userId: UUID;
  tenantId: UUID;
  service: string;
  eventType: string;
  eventData?: T;
  correlationId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  occurredAt: string;
}
```

### EventContext

Context parameters extracted from the request for creating events.

```typescript
import type { UUID } from '@intterra/shared-domain/value-objects';

interface EventContext {
  userId: UUID;
  tenantId: UUID;
  service: string;
  correlationId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  occurredAt?: string;
}
```

### EventDetails<T>

Event-specific parameters defining the event type and data.

```typescript
interface EventDetails<T extends Record<string, unknown>> {
  eventType: string;
  eventData?: T;
}
```

### buildEvent<T>(context, details)

Create an event from context and event details. Separates request context from event-specific information.

```typescript
function buildEvent<T extends Record<string, unknown>>(
  context: EventContext,
  details: EventDetails<T>,
): Event<T>;
```

### EventBuilder<T>

Fluent builder for creating events. Use when you need conditional field building.

```typescript
import type { UUID } from '@intterra/shared-domain/value-objects';

class EventBuilder<T extends Record<string, unknown>> {
  withUserId(userId: UUID): this;
  withTenantId(tenantId: UUID): this;
  withService(service: string): this;
  withEventType(eventType: string): this;
  withEventData(eventData: T): this;
  withCorrelationId(correlationId: string): this;
  withSessionId(sessionId: string): this;
  withIpAddress(ipAddress: string): this;
  withUserAgent(userAgent: string): this;
  withOccurredAt(occurredAt: string): this;
  build(): Event<T>;
}
```

### extractEventContext(request, serviceName)

Extract event context from a Fastify request. Returns UUID objects from `request.principal` and `request.resolvedTenantId`.

```typescript
function extractEventContext(request: FastifyRequest, serviceName: string): EventContext;
```

### IEventLogPublisher

Publisher interface with two implementations: `ServiceBusEventLogPublisher` and `MockEventLogPublisher`.

```typescript
interface IEventLogPublisher {
  publish<T extends Record<string, unknown>>(event: Event<T>): Promise<PublishResult>;
  publishBatch<T extends Record<string, unknown>>(events: Event<T>[]): Promise<PublishResult[]>;
  close(): Promise<void>;
}
```

### createEventLogPublisher(config)

Factory function to create the appropriate publisher based on configuration.

```typescript
function createEventLogPublisher(config: EventLogClientConfig): IEventLogPublisher;
```

## Best Practices

1. **Use meaningful event types** - Follow a pattern like `resource.action` (e.g., `user.login`, `incident.created`)

2. **Include correlation IDs** - Use correlation IDs to trace related events across services

3. **Define typed event data** - Create interfaces for your event data structures

4. **Handle publish failures gracefully** - Check `result.success` and log errors appropriately

5. **Clean up resources** - Always call `publisher.close()` when shutting down

6. **Use mock publisher in tests** - Don't publish real events during testing

7. **Keep event data flat** - Avoid deeply nested objects in eventData when possible

8. **Include context** - Add IP address, user agent, session ID when available

## License

ISC
