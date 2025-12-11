# @intterra/event-log

Event log types and utilities for building and publishing domain events. This package provides the event schema, builder utilities, and mediator middleware for event publishing.

> **Note**: This package defines event types and building logic. For the actual message transport, see `@intterra/message-bus`.

## Installation

```json
{
  "dependencies": {
    "@intterra/event-log": "workspace:*"
  }
}
```

## Exports

### Event Types

- `EventLog<T>` - Strongly-typed event interface
- `EventContext` - Context for building events (userId, tenantId, service, etc.)
- `EventDetails<T>` - Event-specific parameters (eventType, eventData)

### Building Events

- `createEvent<T>()` - Fluent builder pattern
- `buildEvent(context, details)` - Build from context and details

### Configuration

- `EventLogClientConfig` - Configuration interface
- `getEventLogClientConfig()` / `loadEventLogClientConfig()` - Load config from environment

### Mediator Integration

- `Ctx` - Extended mediator context with event recording capabilities
- `createEventLoggingContext(ctx)` - Create event logging context for use cases
- `createEventPublisherMiddleware(opts)` - Middleware for automatic event publishing after use case execution

### Legacy Support

- `logEvent(opts)` - Direct publishing shim for non-use-case code _(deprecated)_

## Usage

### Building Events with the Builder Pattern

```typescript
import { createEvent } from '@intterra/event-log';
import { UUID } from '@intterra/shared-domain/value-objects';

const event = createEvent<{ loginMethod: string }>()
  .withUserId(new UUID('...'))
  .withTenantId(new UUID('...'))
  .withService('identity-svc')
  .withEventType('user.login')
  .withEventData({ loginMethod: 'password' })
  .build();
```

### Building Events from Context

```typescript
import { buildEvent, type EventContext } from '@intterra/event-log';

const context: EventContext = {
  userId: principal.userId,
  tenantId: resolvedTenantId,
  service: 'identity-svc',
};

const event = buildEvent(context, {
  eventType: 'user.login',
  eventData: { loginMethod: 'password' },
});
```

### Mediator Integration (Recommended)

The preferred pattern is to use the mediator middleware for automatic event publishing. Use cases add events to the context, and the middleware publishes them after successful execution.

#### 1. Create Event Logging Context

In your bootstrap, create the event logging context and pass it to use cases:

```typescript
import { createEventLoggingContext, createEventPublisherMiddleware, type Ctx } from '@intterra/event-log';
import { Mediator } from '@intterra/mediator';

// Create mediator with event publisher middleware
const mediator = new Mediator<Ctx, UseCaseKey, UseCaseMap>({
  useCases,
  middleware: [
    createEventPublisherMiddleware({
      publisher: messagePublisher, // from @intterra/message-bus
      logPublishErrors: true,
      throwOnPublishError: false,
    }),
  ],
});
```

#### 2. Add Events in Use Cases

Use cases can add events to the context. The middleware publishes them after the use case completes:

```typescript
import type { Ctx } from '@intterra/event-log';

export class CreateAttachment {
  handle = async (ctx: Ctx, request: Request): Promise<Response> => {
    const { events } = ctx;

    // ... business logic ...

    // Add event - will be published by middleware after use case completes
    events.add('attachment.created', {
      attachmentId: attachment.id,
      fileName: attachment.fileName,
    });

    return { attachment };
  };
}
```

### Legacy Direct Publishing

For code not yet migrated to the use-case pattern, use `logEvent`:

```typescript
import { logEvent, type EventContext } from '@intterra/event-log';
import type { IMessagePublisher } from '@intterra/message-bus';

const ctx: EventContext = {
  userId: principal.userId,
  tenantId: resolvedTenantId,
  service: 'my-svc',
};

await logEvent({
  publisher,
  ctx,
  eventType: 'user.login',
  eventData: { loginMethod: 'password' },
});
```

## Configuration

The package reads configuration from environment variables:

| Variable                                  | Default                      | Description                         |
| ----------------------------------------- | ---------------------------- | ----------------------------------- |
| `EVENT_LOG_SERVICE_BUS_CONNECTION_STRING` | -                            | Azure Service Bus connection string |
| `EVENT_LOG_SERVICE_BUS_TOPIC_NAME`        | `eventlog.createLogRequest`  | Topic name                          |
| `EVENT_LOG_USE_MOCK`                      | `false`                      | Use mock publisher                  |
| `EVENT_LOG_MAX_RETRIES`                   | `3`                          | Max retry attempts                  |
| `EVENT_LOG_RETRY_DELAY_MS`                | `1000`                       | Initial retry delay (ms)            |
| `EVENT_LOG_MAX_RETRY_DELAY_MS`            | `30000`                      | Max retry delay (ms)                |
| `EVENT_LOG_BATCH_ENABLED`                 | `false`                      | Enable batch publishing             |
| `EVENT_LOG_BATCH_MAX_SIZE`                | `100`                        | Max batch size                      |
| `EVENT_LOG_BATCH_MAX_WAIT_MS`             | `5000`                       | Max wait before flushing batch      |

## EventLog Schema

```typescript
interface EventLog<T extends Record<string, unknown>> {
  userId: string;
  tenantId: string;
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

