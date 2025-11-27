# @intterra/event-log

Event Log Client for publishing events to the event-log-svc via Azure Service Bus.

## Features

- 🔒 **Strongly-typed events** - Generic `Event<T>` type for type-safe event details
- 🔌 **Azure Service Bus integration** - Production-ready publisher implementation
- 🧪 **Mock publisher** - Built-in mock for testing without external dependencies
- ⚙️ **Environment-based configuration** - Type-safe configuration loading
- 🔄 **Automatic retries** - Configurable retry logic with exponential backoff
- 📦 **Batch publishing** - Support for publishing multiple events efficiently
- 🎯 **Fastify plugin** - Automatic event publishing via route configuration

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
# Optional - only required when EVENT_LOG_USE_MOCK=false (default)
EVENT_LOG_SERVICE_BUS_CONNECTION_STRING=Endpoint=sb://...

# Optional configuration
EVENT_LOG_SERVICE_BUS_TOPIC_NAME=eventlog.createLogRequest  # Default: eventlog.createLogRequest
EVENT_LOG_USE_MOCK=false                                    # Default: false (use Service Bus in production)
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

When using **`extractEventPublishContext()`** with Fastify, UUID objects are automatically extracted from `request.principal.userId` and `request.resolvedTenantId`:

```typescript
import { extractEventPublishContext, buildEvent } from '@intterra/event-log';
import { SERVICE_NAME } from '@src/service-name';

// UUID objects automatically extracted from authenticated request
const context = extractEventPublishContext(request, SERVICE_NAME);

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
import { SERVICE_NAME } from '@src/service-name';

const event = createEvent()
  .withUserId(new UUID('123e4567-e89b-12d3-a456-426614174000'))
  .withTenantId(new UUID('123e4567-e89b-12d3-a456-426614174001'))
  .withService(SERVICE_NAME)
  .withEventType('user.login')
  .build();
```

### Two Ways to Create Events

The library provides two approaches for creating events:

#### 1. Context + Details Pattern (Recommended)

Use `buildEvent()` with context and details. Extract context once from the request and reuse it for multiple events:

```typescript
import { buildEvent, extractEventPublishContext } from '@intterra/event-log';
import { SERVICE_NAME } from '@src/service-name';

interface UserLoginData {
  loginMethod: string;
  successful: boolean;
  attemptCount: number;
}

// Extract context from Fastify request (contains UUID objects)
const context = extractEventPublishContext(request, SERVICE_NAME);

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
import { SERVICE_NAME } from '@src/service-name';

const event = createEvent<UserLoginData>()
  .withUserId(new UUID('123e4567-e89b-12d3-a456-426614174000'))
  .withTenantId(new UUID('123e4567-e89b-12d3-a456-426614174001'))
  .withService(SERVICE_NAME)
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

**Recommendation**: Use the context + details pattern (option 1) with `extractEventPublishContext()` for most use cases. It's more concise and encourages context reuse.

### Basic Event Publishing

```typescript
import {
  createEventLogPublisher,
  getEventLogClientConfig,
  buildEvent,
  extractEventPublishContext,
} from '@intterra/event-log';
import { SERVICE_NAME } from '@src/service-name';

// Load configuration from environment
const config = getEventLogClientConfig();

// Create publisher instance (async)
const publisher = await createEventLogPublisher(config);

// Define your event data type
interface UserLoginData {
  loginMethod: string;
  successful: boolean;
  attemptCount: number;
}

// Extract context from request (or create manually)
const context = extractEventPublishContext(request, SERVICE_NAME);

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
import { buildEvent, extractEventPublishContext } from '@intterra/event-log';
import { SERVICE_NAME } from '@src/service-name';

// Extract context once from your request
const context = extractEventPublishContext(request, SERVICE_NAME);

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

The `extractEventPublishContext()` helper extracts event context from Fastify requests:

```typescript
import { extractEventPublishContext, buildEvent } from '@intterra/event-log';
import { SERVICE_NAME } from '@src/service-name';

// Usage in route handler
fastify.post('/login', async (request, reply) => {
  const context = extractEventPublishContext(request, SERVICE_NAME);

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
const context = extractEventPublishContext(request, SERVICE_NAME);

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
const context = extractEventPublishContext(request, SERVICE_NAME);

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
import { SERVICE_NAME } from '@src/service-name';

fastify.post<{
  Body: { email: string; password: string };
}>('/auth/login', async (request, reply) => {
  const context = extractEventPublishContext(request, SERVICE_NAME);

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
import { SERVICE_NAME } from '@src/service-name';

fastify.post<{
  Body: { title: string; description: string; severity: string };
}>('/incidents', async (request, reply) => {
  const context = extractEventPublishContext(request, SERVICE_NAME);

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
import { SERVICE_NAME } from '@src/service-name';

fastify.post('/auth/logout', async (request, reply) => {
  const context = extractEventPublishContext(request, SERVICE_NAME);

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
import { SERVICE_NAME } from '@src/service-name';

declare module 'fastify' {
  interface FastifyInstance {
    eventLogPublisher: IEventLogPublisher;
  }
}

const fastify = Fastify();

// Register as a plugin
async function eventLogPlugin(fastify: FastifyInstance) {
  const config = getEventLogClientConfig();
  const publisher = await createEventLogPublisher(config);

  fastify.decorate('eventLogPublisher', publisher);

  // Clean up on shutdown
  fastify.addHook('onClose', async () => {
    await publisher.close();
  });
}

fastify.register(eventLogPlugin);

// Use in routes
fastify.post('/users/:id/actions', async (request, reply) => {
  const context = extractEventPublishContext(request, SERVICE_NAME);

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

## Automatic Event Publishing with Fastify Plugin

The Fastify Events Plugin provides automatic event publishing through route configuration. Instead of manually calling `publisher.publish()` in every handler, declare events at the route level and let the plugin handle publishing automatically.

### Plugin Features

- 🎯 **Declarative configuration** - Define events in route config, not handler code
- 🔄 **Lifecycle hooks** - Publish events at different request stages (attempt, success, failure)
- 📊 **Static and dynamic data** - Support for both fixed event data and request-based callbacks
- ⚡ **Non-blocking** - Event publishing failures don't break requests (configurable)
- 🧪 **Testable** - Easy to test routes without worrying about event publishing

### Installation

```typescript
import fastifyEventsPlugin from '@intterra/http';
import { extractEventPublishContext, buildEvent } from '@intterra/event-log';

await fastify.register(fastifyEventsPlugin, {
  publisher: eventLogPublisher,
  serviceName: SERVICE_NAME,
  logPublishErrors: true, // Default: true - log errors when publishing fails
  throwOnPublishError: false, // Default: false - don't break requests on publish errors
});

// Extract event context in route handlers for manual publishing
fastify.post('/users', async (request, reply) => {
  // Extract event context from request when needed for manual publishing
  const eventContext = extractEventPublishContext(request, SERVICE_NAME);
  
  // Use for manual event publishing
  await publisher.publish(
    buildEvent(eventContext, {
      eventType: 'custom.event',
      eventData: { action: 'performed' },
    }),
  );
});
```

### Basic Usage - Static Events

Publish events with static data that doesn't depend on the request:

```typescript
fastify.post(
  '/users/:id/verify',
  {
    config: {
      events: {
        attempt: {
          eventType: 'user.verification.attempt',
        },
        success: {
          eventType: 'user.verification.success',
          eventData: { method: 'email' },
        },
        failure: {
          eventType: 'user.verification.failure',
          eventData: { reason: 'unknown' },
        },
      },
    },
  },
  async (request, reply) => {
    // Your handler logic - events publish automatically!
    const { id } = request.params;
    await verifyUser(id);
    return { verified: true };
  },
);
```

### Dynamic Events - Request-Based Data

Use callbacks to extract data from the request, reply, or error:

```typescript
interface UserLoginData {
  email: string;
  loginMethod: string;
  successful: boolean;
}

fastify.post<{ Body: { email: string; password: string } }>(
  '/auth/login',
  {
    config: {
      events: {
        attempt: {
          eventType: 'user.login.attempt',
          eventData: request => ({
            email: request.body.email,
            loginMethod: 'password',
          }),
        },
        success: {
          eventType: 'user.login.success',
          eventData: async (request, reply) => ({
            email: request.body.email,
            loginMethod: 'password',
            successful: true,
            statusCode: reply?.statusCode,
          }),
        },
        failure: {
          eventType: 'user.login.failure',
          eventData: async (request, reply, error) => ({
            email: request.body.email,
            loginMethod: 'password',
            successful: false,
            errorMessage: error?.message,
          }),
        },
      },
    },
  },
  async (request, reply) => {
    const { email, password } = request.body;
    const user = await authenticateUser(email, password);
    return reply.send({ user });
  },
);
```

### Event Lifecycle Stages

The plugin publishes events at three different lifecycle stages:

| Stage       | Hook         | When It Fires                          | Use Case                                      |
| ----------- | ------------ | -------------------------------------- | --------------------------------------------- |
| **attempt** | `onRequest`  | Before route handler executes          | Track all requests, including those that fail |
| **success** | `onResponse` | After successful response (2xx status) | Track successful operations only              |
| **failure** | `onError`    | When an error is thrown                | Track failures, capture error details         |

```typescript
// Example: Track all three stages
fastify.post(
  '/incidents',
  {
    config: {
      events: {
        // Fires immediately when request arrives
        attempt: {
          eventType: 'incident.create.attempt',
          eventData: request => ({
            requestId: request.id,
          }),
        },
        // Fires only if handler succeeds with 2xx status
        success: {
          eventType: 'incident.create.success',
          eventData: async (request, reply) => ({
            incidentId: (reply as any).incident?.id,
            statusCode: reply?.statusCode,
          }),
        },
        // Fires only if handler throws an error
        failure: {
          eventType: 'incident.create.failure',
          eventData: async (request, reply, error) => ({
            errorType: error?.name,
            errorMessage: error?.message,
          }),
        },
      },
    },
  },
  createIncidentHandler,
);
```

### Disabling Events for Specific Routes

Temporarily disable event publishing for a route:

```typescript
fastify.get(
  '/health',
  {
    config: {
      events: {
        disabled: true, // Don't publish events for health checks
      },
    },
  },
  async () => ({ status: 'healthy' }),
);
```

### Accessing Request Context

Event callbacks receive the full Fastify request, reply, and error objects, allowing you to extract any data you need from the request:

```typescript
import { extractEventPublishContext, buildEvent } from '@intterra/event-log';
import { SERVICE_NAME } from '@src/service-name';

fastify.put<{ Params: { id: string }; Body: UpdateData }>(
  '/users/:id',
  {
    config: {
      events: {
        success: {
          eventType: 'user.updated',
          eventData: async (request, reply) => ({
            userId: request.params.id,
            updatedFields: Object.keys(request.body),
            principal: request.principal?.userId.toString(),
            tenantId: request.resolvedTenantId?.toString(),
            ipAddress: request.ip,
            userAgent: request.headers['user-agent'],
            statusCode: reply?.statusCode,
          }),
        },
      },
    },
  },
  async (request, reply) => {
    const user = await updateUser(request.params.id, request.body);

    // Extract event context for manual publishing
    const eventContext = extractEventPublishContext(request, SERVICE_NAME);
    await publisher.publish(
      buildEvent(eventContext, {
        eventType: 'user.profile.updated',
        eventData: { userId: user.id, section: 'personal-info' },
      }),
    );

    return reply.send({ user });
  },
);
```

### Error Handling Configuration

Control how the plugin handles publishing failures:

```typescript
import { SERVICE_NAME } from '@src/service-name';

// Option 1: Silent failures (default) - log but don't throw
await fastify.register(fastifyEventsPlugin, {
  publisher: eventLogPublisher,
  serviceName: SERVICE_NAME,
  logPublishErrors: true, // Log to request.log.error
  throwOnPublishError: false, // Don't throw, continue processing
});

// Option 2: Throw on failures - break the request if publishing fails
await fastify.register(fastifyEventsPlugin, {
  publisher: eventLogPublisher,
  serviceName: SERVICE_NAME,
  throwOnPublishError: true, // Throw error, fail the request
});

// Option 3: Completely silent - no logging
await fastify.register(fastifyEventsPlugin, {
  publisher: eventLogPublisher,
  serviceName: SERVICE_NAME,
  logPublishErrors: false, // Don't log errors
  throwOnPublishError: false, // Don't throw errors
});
```

### Manual Event Publishing with Request Context

For manual event publishing in route handlers, use `extractEventPublishContext()` to get the event context from the request:

**Benefits:**
- ✅ Simple utility function to extract context from request
- ✅ Works with auth middleware that populates `principal` and `resolvedTenantId`
- ✅ Extracts correlation ID, session ID, IP address, and user agent automatically
- ✅ Reusable context for multiple events in the same handler

```typescript
import { extractEventPublishContext, buildEvent } from '@intterra/event-log';
import { SERVICE_NAME } from '@src/service-name';

// Usage in route handlers
fastify.post('/users', async (request, reply) => {
  const user = await createUser(request.body);

  // Extract event context from request
  const eventContext = extractEventPublishContext(request, SERVICE_NAME);
  await publisher.publish(
    buildEvent(eventContext, {
      eventType: 'user.profile.created',
      eventData: { userId: user.id },
    }),
  );

  return reply.send({ user });
});

// Use with batch publishing - extract context once and reuse
fastify.post('/incidents', async (request, reply) => {
  const incident = await createIncident(request.body);

  // Extract context once and reuse for multiple events
  const eventContext = extractEventPublishContext(request, SERVICE_NAME);
  const events = [
    buildEvent(eventContext, {
      eventType: 'incident.created',
      eventData: { incidentId: incident.id },
    }),
    buildEvent(eventContext, {
      eventType: 'notification.queued',
      eventData: { recipientCount: 5 },
    }),
  ];

  await publisher.publishBatch(events);

  return reply.send({ incident });
});
```

**Note:** When using `extractEventPublishContext()`, call it after authentication and tenant resolution middleware have run. This ensures that `userId` and `tenantId` are properly populated from `request.principal` and `request.resolvedTenantId`.

### Real-World Example - User Registration Flow

```typescript
interface UserRegistrationData {
  email: string;
  registrationMethod: 'email' | 'oauth';
  referralSource?: string;
  userId?: string;
}

fastify.post<{ Body: { email: string; password: string; referralCode?: string } }>(
  '/auth/register',
  {
    config: {
      events: {
        // Track all registration attempts
        attempt: {
          eventType: 'user.registration.attempt',
          eventData: request => ({
            email: request.body.email,
            registrationMethod: 'email',
            referralSource: request.body.referralCode,
          }),
        },
        // Track successful registrations with user ID
        success: {
          eventType: 'user.registration.success',
          eventData: async (request, reply) => {
            const userId = (reply as any).user?.id;
            return {
              email: request.body.email,
              registrationMethod: 'email',
              referralSource: request.body.referralCode,
              userId,
            };
          },
        },
        // Track failures with error details
        failure: {
          eventType: 'user.registration.failure',
          eventData: async (request, reply, error) => ({
            email: request.body.email,
            registrationMethod: 'email',
            errorType: error?.name,
            errorMessage: error?.message,
          }),
        },
      },
    },
  },
  async (request, reply) => {
    const { email, password, referralCode } = request.body;

    // Validate input
    if (!isValidEmail(email)) {
      throw new BadValueError('Invalid email address');
    }

    // Create user
    const user = await createUser({ email, password, referralCode });

    return reply.code(201).send({ user });
  },
);
```

### Testing with the Events Plugin

The plugin integrates seamlessly with Fastify's test injection:

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import Fastify from 'fastify';
import fastifyEventsPlugin from '@intterra/event-log';
import { MockEventLogPublisher } from '@intterra/event-log';

describe('User routes with events', () => {
  let fastify: FastifyInstance;
  let mockPublisher: MockEventLogPublisher;

  beforeEach(async () => {
    fastify = Fastify();
    mockPublisher = new MockEventLogPublisher();

    await fastify.register(fastifyEventsPlugin, {
      publisher: mockPublisher,
      serviceName: 'test-service',
    });

    fastify.post(
      '/users',
      {
        config: {
          events: {
            success: {
              eventType: 'user.created',
              eventData: request => ({
                email: request.body.email,
              }),
            },
          },
        },
      },
      async request => {
        return { id: '123', email: request.body.email };
      },
    );
  });

  it('should publish event on successful user creation', async () => {
    const response = await fastify.inject({
      method: 'POST',
      url: '/users',
      payload: { email: 'test@example.com' },
    });

    expect(response.statusCode).toBe(200);
    expect(mockPublisher.getPublishedEvents()).toHaveLength(1);
    expect(mockPublisher.getPublishedEvents()[0]?.eventType).toBe('user.created');
  });
});
```

### Type Safety with EventStageConfig

The plugin provides full TypeScript support for type-safe event configuration:

```typescript
import type { EventStageConfig } from '@intterra/event-log';

interface CustomEventData {
  action: string;
  resourceId: string;
  metadata: Record<string, unknown>;
}

// Define reusable event configurations
const auditEventConfig: EventStageConfig<CustomEventData> = {
  eventType: 'audit.action',
  eventData: request => ({
    action: 'resource_accessed',
    resourceId: request.params.id,
    metadata: {
      method: request.method,
      url: request.url,
    },
  }),
};

// Use in routes
fastify.get(
  '/resources/:id',
  {
    config: {
      events: {
        success: auditEventConfig,
      },
    },
  },
  resourceHandler,
);
```

### Benefits Over Manual Publishing

**Before (Manual):**

```typescript
fastify.post('/users', async (request, reply) => {
  try {
    // Attempt event
    await publisher.publish(buildEvent(context, { eventType: 'user.create.attempt' }));

    const user = await createUser(request.body);

    // Success event
    await publisher.publish(
      buildEvent(context, {
        eventType: 'user.create.success',
        eventData: { userId: user.id },
      }),
    );

    return reply.send({ user });
  } catch (error) {
    // Failure event
    await publisher.publish(
      buildEvent(context, {
        eventType: 'user.create.failure',
        eventData: { error: error.message },
      }),
    );
    throw error;
  }
});
```

**After (Automatic):**

```typescript
fastify.post(
  '/users',
  {
    config: {
      events: {
        attempt: { eventType: 'user.create.attempt' },
        success: {
          eventType: 'user.create.success',
          eventData: async (request, reply) => ({
            userId: (reply as any).user?.id,
          }),
        },
        failure: {
          eventType: 'user.create.failure',
          eventData: (request, reply, error) => ({
            error: error?.message,
          }),
        },
      },
    },
  },
  async (request, reply) => {
    const user = await createUser(request.body);
    return reply.send({ user });
  },
);
```

**Advantages:**

- ✅ Less boilerplate - no try/catch for event publishing
- ✅ Cleaner handlers - business logic separated from event publishing
- ✅ Consistent patterns - same configuration style across all routes
- ✅ Error resilient - publishing failures don't break requests by default
- ✅ Better testing - easier to test handlers without mocking publishers

### When to Use Manual vs Automatic Publishing

Both approaches have value depending on your use case:

**Use the Fastify Events Plugin when:**

- ✅ Publishing HTTP request/response lifecycle events (attempt, success, failure)
- ✅ Tracking API endpoint usage patterns
- ✅ You want consistent event publishing across all routes
- ✅ Event data can be derived from request, reply, or error objects
- ✅ You prefer declarative configuration over imperative code

**Use Manual Publishing when:**

- ✅ Publishing from **domain services or use cases** (application layer)
- ✅ Events represent **business domain events** not tied to HTTP
- ✅ Publishing from background jobs, scheduled tasks, or message handlers
- ✅ Complex event logic that depends on business rules or aggregates
- ✅ Publishing multiple related events as part of a single business transaction
- ✅ Need fine-grained control over when and how events are published

**Example - Hybrid Approach:**

```typescript
import { SERVICE_NAME } from '@src/service-name';

// Route handler with automatic HTTP lifecycle events
fastify.post(
  '/users',
  {
    config: {
      events: {
        attempt: { eventType: 'api.user.create.attempt' }, // HTTP tracking
        success: { eventType: 'api.user.create.success' }, // HTTP tracking
      },
    },
  },
  async (request, reply) => {
    // Delegate to use case which handles domain events manually
    const result = await createUserUseCase.execute(request.body);
    return reply.send(result);
  },
);

// Use case layer - Manual publishing for domain events
class CreateUserUseCase {
  constructor(
    private userRepository: IUserRepository,
    private eventPublisher: IEventLogPublisher,
  ) {}

  async execute(data: CreateUserData): Promise<User> {
    const user = User.create(data);
    await this.userRepository.save(user);

    // Publish domain event manually - this represents a business event
    const context = {
      userId: user.id,
      tenantId: user.tenantId,
      service: SERVICE_NAME,
    };

    await this.eventPublisher.publish(
      buildEvent(context, {
        eventType: 'user.created', // Domain event
        eventData: {
          userId: user.id.toString(),
          email: user.email,
          role: user.role,
          createdAt: user.createdAt.toISOString(),
        },
      }),
    );

    return user;
  }
}
```

In this hybrid approach:

- **Fastify plugin** tracks HTTP-level events (`api.user.create.attempt`, `api.user.create.success`)
- **Manual publishing** in use cases tracks domain events (`user.created`) with rich business context

This separation keeps your domain layer independent of HTTP concerns while still benefiting from automatic request/response tracking.

## Advanced Usage

### Conditional Event Building with Builder Pattern

When you need to conditionally add optional fields, use the builder pattern:

```typescript
import { createEvent } from '@intterra/event-log';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { SERVICE_NAME } from '@src/service-name';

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
    .withService(SERVICE_NAME)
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
import { SERVICE_NAME } from '@src/service-name';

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
      service: SERVICE_NAME,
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
import { buildEvent, extractEventPublishContext } from '@intterra/event-log';
import type { UserLoginData } from './types/events';
import { SERVICE_NAME } from '@src/service-name';

// Extract context from Fastify request
const context = extractEventPublishContext(request, SERVICE_NAME);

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

### extractEventPublishContext(request, serviceName)

Extract event context from a Fastify request. Returns UUID objects from `request.principal` and `request.resolvedTenantId`.

```typescript
function extractEventPublishContext(request: FastifyRequest, serviceName: string): EventContext;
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
async function createEventLogPublisher(config: EventLogClientConfig): Promise<IEventLogPublisher>;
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
