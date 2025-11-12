# GitHub Copilot Agent Task: Refactor Event Log Service to Match Attachment Service Architecture

## Objective

Refactor the `event-log-svc` to follow the feature-based architectural patterns and coding standards established in `attachment-svc`. This involves restructuring from a service-layer architecture to a use-case-driven feature architecture.

## Context

The `event-log-svc` currently follows a traditional layered architecture with:
- Centralized services in `app/services/`
- Routes in `adapters/http/routes/`
- Schemas in `adapters/http/schemas/`
- Generic service interfaces

We need to migrate to the `attachment-svc` pattern which uses:
- Feature-based organization under `features/`
- Co-located routes, use cases, and schemas
- Single-purpose use cases instead of generic services
- Strongly typed use-case registries

## Reference Architecture

**Target structure** (from `attachment-svc`):
```
features/
├── {feature-name}/
│   ├── index.ts                    # Feature exports
│   ├── routes.ts                   # Route registration
│   ├── use-cases.ts                # Strongly typed use-case registry
│   ├── schemas/                    # Shared schemas (optional)
│   │   └── shared.schema.ts
│   └── {use-case-name}/            # Individual use cases
│       ├── {use-case-name}.route.ts
│       ├── {use-case-name}.route.spec.ts
│       ├── {use-case-name}.use-case.ts
│       └── {use-case-name}.use-case.spec.ts
```

## Refactoring Tasks

### 1. Identify Feature Boundaries

Current services to convert:
- `event.service.ts` → `features/events/`
- `event-type.service.ts` → `features/event-types/`
- `retention-policy.service.ts` → `features/retention-policies/`
- `pii-access-log.service.ts` → `features/pii-management/`
- `pii-classification.service.ts` → `features/pii-management/`

### 2. Decompose Services into Use Cases

For **each method** in existing services (`app/services/*.service.ts`):

1. **Create a dedicated use case** implementing `KeyedUseCase` in `features/{feature-name}/{operation}-{entity}/`
   - Example: `EventService.searchEvents()` → `features/events/search-events/search-events.use-case.ts`
   - Example: `EventService.getEventById()` → `features/events/get-event/get-event.use-case.ts`
   - Example: `RetentionPolicyService.createPolicy()` → `features/retention-policies/create-retention-policy/create-retention-policy.use-case.ts`

2. **Use the KeyedUseCase pattern** for all use cases:
   - Define a unique string literal `key` (e.g., `'event.get'`, `'retention-policy.create'`)
   - Implement `KeyedUseCase<Ctx, typeof key, Request, Response>` interface
   - Provide a `handle: Handler<Ctx, Request, Response>` method (NOT `execute`)
   - Create a factory function `make{UseCaseName}(deps: Deps)` that returns the use case instance
   - Define `Request` and `Response` types for strong typing

3. **Extract the business logic** from the service method into the use case
   - Keep repository interactions
   - Maintain authorization checks
   - Preserve validation logic
   - **Extract shared utility methods** into dedicated services (see section 2.1)

4. **Create use-case tests** by extracting relevant test cases from `*.service.spec.ts`
   - File: `{use-case-name}.use-case.spec.ts`
   - Co-locate with use case implementation

#### 2.1. Authorization Pattern: Use IAuthorizationService Directly in Use Cases

**IMPORTANT**: The `EventLogAuthorizationClient` should be **eliminated**. Authorization checks should be handled directly within use cases using **private static methods** and `IAuthorizationService`.

**Pattern to Follow** (from `attachment-svc`):

```typescript
// Use case Deps - include IAuthorizationService directly
export type Deps = {
  eventLogRepository: IEventLogRepository;
  authorizationService: IAuthorizationService; // ✅ Direct dependency
  // ... other dependencies
};

export class GetEvent implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventLogRepository, authorizationService } = this.deps;

    // ✅ Call private static method for authorization
    await GetEvent.enforceEventRead(principal, request.eventId, resolvedTenantId, authorizationService);

    const event = await eventLogRepository.findById(request.eventId, resolvedTenantId);
    return { event };
  };

  // ✅ Private static method for authorization logic
  private static async enforceEventRead(
    principal: Principal,
    eventId: string,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = {
      kind: 'event-log',
      id: eventId,
      tenant: tenantId,
      service: SERVICE_NAME,
      uri: `tenant/${tenantId.attributes.value}/event/${eventId}`,
    };
    await authorizationService.enforceOrThrow(principal, 'read', resource);
  }
}
```

**What to Do**:

1. **Remove `EventLogAuthorizationClient` class** completely from `infrastructure/authorization/authorization-client.ts`
2. **For each authorization method** in the client (e.g., `enforceEventRead()`, `enforceEventTypeManagement()`):
   - Move the logic into a **private static method** within the relevant use case
   - Name it descriptively (e.g., `enforceEventRead`, `enforceEventTypeCreate`)
   - Accept `IAuthorizationService` as the last parameter
3. **Update use case dependencies** to include `authorizationService: IAuthorizationService` instead of `authorizationClient: EventLogAuthorizationClient`
4. **Call the private static method** from the use case's `handle` method
5. **Delete the authorization client interface** from `domain/interfaces/`

**Benefits**:
- **Co-location**: Authorization logic lives with the use case that needs it
- **Explicitness**: Clear what authorization checks each use case performs
- **Testability**: Easy to test authorization logic independently
- **No indirection**: Direct use of `IAuthorizationService` without wrapper layer
- **Follows attachment-svc pattern**: Matches the reference implementation

**Pattern Reference**: 
- `attachment-svc/features/attachments/create-attachment/create-attachment.use-case.ts` (lines 166-178, 180-194)
- Shows private static methods `enforceAttachmentCreate()` and `enforceAttachmentLinkCreate()`

#### 2.2. Extract Shared Service Methods

When a service implementation has **private static methods** (e.g., `EventService.applyPIIHandling()`) that would be used across **multiple use cases**:

1. **Extract into a dedicated service interface** in `domain/interfaces/`
   - Example: `domain/interfaces/pii-handler.interface.ts`
   - Define the interface with all shared methods
   - Use clear, domain-focused naming

2. **Implement in `infrastructure/services/`**
   - Example: `infrastructure/services/pii-handler/pii-handler.service.ts`
   - Implement the interface with the extracted logic
   - Include any necessary dependencies via constructor injection

3. **Register in dependency injection**
   - Add to `bootstrap.ts` for global availability
   - Inject into use cases that need the functionality

**Pattern Reference**: 
- Interface: `attachment-svc/domain/interfaces/url-generator.interface.ts`
- Implementation: `attachment-svc/infrastructure/services/url-generator/azure-storage-url-generator.ts`

**Example from Event Service**:

```typescript
// domain/interfaces/pii-handler.interface.ts
export interface IPiiHandler {
  applyPIIHandling(event: EventLog, piiLevel: 'masked' | 'partial' | 'decrypted'): EventLog;
  maskPIIFields(event: EventLog): EventLog;
  applyMasking(value: string, strategy: string): string;
}

// infrastructure/services/pii-handler/pii-handler.service.ts
export class PiiHandlerService implements IPiiHandler {
  applyPIIHandling(event: EventLog, piiLevel: 'masked' | 'partial' | 'decrypted'): EventLog {
    // Extracted from EventService.applyPIIHandling
    if (!event.piiClassification || piiLevel === 'masked') {
      return this.maskPIIFields(event);
    }
    return event;
  }

  maskPIIFields(event: EventLog): EventLog {
    // Extracted from EventService.maskPIIFields
    const maskedEventData = { ...event.eventData };
    // ... masking logic
    return { ...event, eventData: maskedEventData };
  }

  applyMasking(value: string, strategy: string): string {
    // Extracted from EventService.applyMasking
    switch (strategy) {
      case 'hash': return `***${value.slice(-4)}`;
      // ... other strategies
      default: return '[MASKED]';
    }
  }
}
```

**Usage in Use Cases**:
```typescript
// features/events/get-event/get-event.use-case.ts
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';
import type { EventLog } from '@domain/entities/event-log.entity';

export const key = 'event.get' as const;

export type Request = {
  eventId: string;
  piiLevel?: 'masked' | 'partial' | 'decrypted';
};

export type Response = {
  event: EventLog;
};

export type Deps = {
  eventLogRepository: IEventLogRepository;
  piiHandler: IPiiHandler;
  authorizationClient: EventLogAuthorizationClient;
};

export class GetEvent implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventId, piiLevel = 'masked' } = request;
    const { eventLogRepository, piiHandler, authorizationClient } = this.deps;

    await authorizationClient.enforceEventRead(principal, eventId, resolvedTenantId);
    const event = await eventLogRepository.findById(eventId, resolvedTenantId);
    const processedEvent = piiHandler.applyPIIHandling(event, piiLevel);

    return { event: processedEvent };
  };
}

// Factory function to create use case instance
export const makeGetEvent = (deps: Deps): GetEvent => new GetEvent(deps);
```

**Goal**: Prevent code duplication across use cases while maintaining clean separation of concerns and testability.

**Shared Services to Extract**:
- **PII Handler**: `applyPIIHandling()`, `maskPIIFields()`, `applyMasking()` from `EventService`
- Any other private static methods that are reused across multiple service methods

### 3. Migrate Routes to Feature Folders with Mediator Pattern

For **each route** in `adapters/http/routes/*.route.ts`:

1. **Move route handler** to `features/{feature-name}/{use-case-name}/{use-case-name}.route.ts`
   - Example: `adapters/http/routes/events.route.ts` (GET /events/:id) → `features/events/get-event/get-event.route.ts`
   - Example: `adapters/http/routes/retention-policies.route.ts` (POST /retention-policies) → `features/retention-policies/create-retention-policy/create-retention-policy.route.ts`

2. **Use Mediator Pattern** for invoking use cases in routes
   - Routes receive `EventLogServiceMediator` as a dependency via options
   - Execute use cases via `mediator.execute('use-case-key', ctx, params)`
   - Extract context from request using `extractCtxFromRequest(req, SERVICE_NAME)`
   - **Pattern Reference**: `attachment-svc/features/attachment-links/create-attachment-link/create-attachment-link.route.ts`

3. **Route Structure with Mediator**:
   ```typescript
   // features/events/get-event/get-event.route.ts
   import { extractCtxFromRequest } from '@intterra/http';
   import type { EventLogServiceMediator } from '@src/bootstrap';
   import type { FastifyPluginCallback } from 'fastify';
   import { SERVICE_NAME } from '@src/service-name';

   export interface GetEventOptions {
     mediator: EventLogServiceMediator;
   }

   export const getEventRoute: FastifyPluginCallback<GetEventOptions> = (
     fastify,
     opts,
     done,
   ) => {
     const { mediator } = opts;

     fastify.route({
       method: 'GET',
       url: '/:id',
       preHandler: [tenantResolutionMiddleware],
       schema: {
         tags: ['Events'],
         summary: 'Get event by ID',
         params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
         querystring: Type.Object({
           piiLevel: Type.Optional(Type.Union([
             Type.Literal('masked'),
             Type.Literal('partial'),
             Type.Literal('decrypted'),
           ])),
         }),
         response: {
           200: EventResponseSchema,
         },
       },
       config: {
         auth: {
           requires: [
             {
               action: 'event:read',
               resource: req => describeResource(req, 'event', SERVICE_NAME),
             },
           ],
         },
       },
       handler: async (request, reply) => {
         const ctx = extractCtxFromRequest(request, SERVICE_NAME);

         const result = await mediator.execute('event.get', ctx, {
           eventId: request.params.id,
           piiLevel: request.query.piiLevel,
         });

         return reply.send(result);
       },
     });
     done();
   };
   ```

4. **Embed schemas directly in route file** (unless shared across multiple routes)
   - Move from `adapters/http/schemas/*.schema.ts` into route file
   - Define schemas at top of route file using TypeBox
   - Keep schemas close to their single consumer

5. **Create shared schemas** only when needed by multiple routes in the same feature
   - Location: `features/{feature-name}/schemas/shared.schema.ts`
   - Example: If multiple retention policy routes share `RetentionPolicySchema`, place it in `features/retention-policies/schemas/shared.schema.ts`

6. **Extract route tests** from existing test files
   - File: `{use-case-name}.route.spec.ts`
   - Co-locate with route implementation
   - Pull relevant tests from `adapters/http/routes/*.route.spec.ts` or service tests

### 4. Create Feature Organization Files

For **each feature folder**, create:

#### `index.ts` - Feature Exports
```typescript
// Example: features/retention-policies/index.ts
export * from './routes';
export * from './use-cases';
export * from './create-retention-policy/create-retention-policy.use-case';
export * from './get-retention-policy/get-retention-policy.use-case';
// ... other use cases
```

#### `routes.ts` - Route Registration with Mediator

```typescript
// Example: features/retention-policies/routes.ts
import type { FastifyPluginCallback } from 'fastify';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { createRetentionPolicyRoute } from './create-retention-policy/create-retention-policy.route';
import { getRetentionPolicyRoute } from './get-retention-policy/get-retention-policy.route';
// ... other routes

export interface RetentionPolicyRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildRetentionPolicyRoutes: FastifyPluginCallback<RetentionPolicyRoutesOptions> = (
  fastify,
  opts,
  done,
) => {
  const { mediator } = opts;
  fastify.register(createRetentionPolicyRoute, { mediator });
  fastify.register(getRetentionPolicyRoute, { mediator });
  // ... other routes
  done();
};
```

**Pattern Reference**: `attachment-svc/features/attachments/routes.ts`

#### `use-cases.ts` - Strongly Typed Use-Case Registry with KeyedUseCase

Each feature needs a `use-cases.ts` file that follows the KeyedUseCase aggregation pattern:
1. **Context type** (`Ctx`) - The request context passed to use cases
2. **Dependencies type** (`Deps`) - Infrastructure dependencies for use cases
3. **BuiltUseCases tuple** - Tuple preserving literal key types
4. **Type derivations** - `AllUseCases`, `UseCaseKey`, `UseCaseMap`
5. **Runtime factory** - `runtimeUseCases()` function that creates use case instances

```typescript
// Example: features/retention-policies/use-cases.ts
import type { Ctx } from '@intterra/event-log';
import {
  makeCreateRetentionPolicy,
  type Deps as CreateDeps,
} from './create-retention-policy/create-retention-policy.use-case';
import {
  makeGetRetentionPolicy,
  type Deps as GetDeps,
} from './get-retention-policy/get-retention-policy.use-case';
// ... other use case imports

export type Ctx = Ctx; // Re-export context type
export type Deps = CreateDeps & GetDeps; // Combine all deps

// Tuple preserves literal key types
export type BuiltUseCases = readonly [
  ReturnType<typeof makeCreateRetentionPolicy>,
  ReturnType<typeof makeGetRetentionPolicy>,
  // ... other use cases
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [
    makeCreateRetentionPolicy(deps),
    makeGetRetentionPolicy(deps),
    // ... other use cases
  ] as const;
}

// Derive types from the tuple
export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];
export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

// Factory function to create runtime use case instances
export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
```

**Pattern Reference**: `attachment-svc/features/attachments/use-cases.ts`

### 5. Consolidate Dependency Injection into Bootstrap

**IMPORTANT**: The `di.ts` file will be **removed** and its functionality consolidated into `bootstrap.ts`.

#### 5.1. Create Service-Level Use Case Aggregator

First, create a service-level `features/use-cases.ts` that aggregates all feature use cases:

```typescript
// features/use-cases.ts
import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  runtimeUseCases as eventsRuntimeUseCases,
  type BuiltUseCases as EventsBuiltUseCases,
  type Deps as EventsDeps,
} from './events/use-cases';
import {
  runtimeUseCases as eventTypesRuntimeUseCases,
  type BuiltUseCases as EventTypesBuiltUseCases,
  type Deps as EventTypesDeps,
} from './event-types/use-cases';
import {
  runtimeUseCases as retentionPoliciesRuntimeUseCases,
  type BuiltUseCases as RetentionPoliciesBuiltUseCases,
  type Deps as RetentionPoliciesDeps,
} from './retention-policies/use-cases';
// ... other feature imports

export type Ctx = CommonContext;
export type Deps = EventsDeps & EventTypesDeps & RetentionPoliciesDeps /* & ... */;

export type AllUseCases =
  | EventsBuiltUseCases[number]
  | EventTypesBuiltUseCases[number]
  | RetentionPoliciesBuiltUseCases[number];
  /* | ... */

export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [
    ...eventsRuntimeUseCases(deps),
    ...eventTypesRuntimeUseCases(deps),
    ...retentionPoliciesRuntimeUseCases(deps),
    // ... other features
  ];
}
```

**Pattern Reference**: `attachment-svc/features/use-cases.ts`

#### 5.2. Create `bootstrap.ts` with Mediator and DI Container

The `bootstrap.ts` file should:
1. Import the service-level use case aggregator
2. Define the **Mediator type** for the service
3. Provide a **`buildMediator()`** function that creates the mediator with use cases
4. Define a **DI Container interface** that extends `Deps` from use cases
5. Provide a **`createEventLogServiceContainer()`** function for initializing all dependencies

**Pattern Reference**: `attachment-svc/bootstrap.ts`

```typescript
// bootstrap.ts
import type { IAuthorizationService } from '@intterra/authz';
import {
  buildAlwaysTrueAuthorizationService,
  buildCasbinAuthorizationService,
  buildEnforcer,
  getDefaultPGEnforcerOptions,
} from '@intterra/authz';
import {
  Mediator,
  createLoggingMiddleware,
  createTimingMiddleware,
} from '@intterra/mediator';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';

// Import service-level use case aggregator
import {
  runtimeUseCases,
  type Ctx,
  type Deps,
  type UseCaseKey,
  type UseCaseMap,
} from './features/use-cases';

// Import repositories, services, clients
import type { EventLogDatabase } from '@infrastructure/database/database';
import { PgEventLogRepository } from '@infrastructure/repositories/event-log.repo.pg';
import { PgEventTypeRepository } from '@infrastructure/repositories/event-type.repo.pg';
import { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';
import { PiiHandlerService } from '@infrastructure/services/pii-handler/pii-handler.service';
// ... other imports

/** Concrete mediator type for this service */
export type EventLogServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

/** Build and return the mediator instance for this service */
export function buildMediator(deps: Deps): EventLogServiceMediator {
  const useCases = runtimeUseCases(deps);

  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [createLoggingMiddleware(), createTimingMiddleware()],
  });
}

/** Complete dependency container interface */
export interface EventLogServiceDIContainer extends Deps {
  database: Kysely<EventLogDatabase>;
  mediator: EventLogServiceMediator;
  serviceBusConsumer?: IServiceBusConsumer;
}

/** Create and configure the DI container */
export async function createEventLogServiceContainer(
  logger: BaseLogger,
  config: ServiceConfig,
): Promise<EventLogServiceDIContainer> {
  // Database setup
  const db = new Kysely<EventLogDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: config.db.pgConnectionString,
      }),
    }),
    plugins: [
      new CamelCasePlugin(), // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  try {
    await db.selectNoFrom(eb => eb.val(1).as('test')).executeTakeFirst();
    logger.info('✅ Database connection successful');
  } catch (error) {
    logger.error('❌ Database connection failed:', error);
    throw error;
  }

  // Authorization setup
  const ignoreAuthorization = (process.env.AUTHZ_IGNORE_AUTHORIZATION ?? 'true') === 'true';
  let authorizationService: IAuthorizationService;
  if (ignoreAuthorization) {
    logger.warn('[authz] CASBIN authorization is DISABLED');
    authorizationService = buildAlwaysTrueAuthorizationService();
  } else {
    const enforcerSettings = getDefaultPGEnforcerOptions();
    const enforcer = await buildEnforcer('pg', enforcerSettings);
    authorizationService = await buildCasbinAuthorizationService(enforcer);
  }

  const authorizationClient = new EventLogAuthorizationClient(authorizationService);

  // Create repositories
  const eventLogRepository = new PgEventLogRepository(db);
  const eventTypeRepository = new PgEventTypeRepository(db);
  const retentionPolicyRepository = new PgRetentionPolicyRepository(db);
  const piiAccessLogRepository = new PgPIIAccessLogRepository(db);
  const piiClassificationRuleRepository = new PgPIIClassificationRuleRepository(db);
  const eventLogProcessingRepository = new PgEventLogProcessingRepository(db);

  // Create shared infrastructure services
  const piiHandler = new PiiHandlerService();

  // Build dependencies object
  const deps: Deps = {
    eventLogRepository,
    eventTypeRepository,
    retentionPolicyRepository,
    piiAccessLogRepository,
    piiClassificationRuleRepository,
    eventLogProcessingRepository,
    authorizationService,
    authorizationClient,
    piiHandler,
    // ... other dependencies
  };

  // Build mediator with all use cases
  const mediator = buildMediator(deps);

  // Optional: Create Service Bus Consumer if configured
  let serviceBusConsumer: IServiceBusConsumer | undefined;
  const serviceBusConfig = getServiceBusConfig();
  if (serviceBusConfig) {
    // ... service bus setup (existing logic)
  }

  return {
    ...deps,
    database: db,
    mediator,
    serviceBusConsumer,
  };
}
```

#### 5.3. Remove `di.ts`

After consolidating into `bootstrap.ts`:
- **Delete** the `di.ts` file completely
- **Update all imports** from `./di` to `./bootstrap`
- **Remove any Fastify decorator** patterns (no more `fastify.decorate()`)
- All dependencies are now injected via the mediator pattern

### 6. Ensure Entity<T> Pattern Compliance

1. **Verify all domain entities** extend `Entity<T>` from `@intterra/shared-domain/entities`
   - Already done: `EventLog`, `EventType`, `RetentionPolicy`, `PiiAccessLog`, `PiiClassificationRule`

2. **Ensure route responses** return entities following the pattern:
   ```typescript
   // ✅ CORRECT - Return entity with metadata
   return {
     ...entity.attributes,
     id: entity.id,
     createdAt: entity.createdAt,
     updatedAt: entity.updatedAt,
     version: entity.version,
   };
   ```

3. **Reference**: `attachment-svc/features/attachments/get-attachment/get-attachment.route.ts` for response structure

### 7. Handle Existing Integration Tests

1. **Preserve integration tests** for repositories:
   - Keep: `infrastructure/repositories/*.repo.spec.ts`
   - Keep: `app/services/*.integration.spec.ts` but consider moving to use-case integration tests

2. **Convert service integration tests** to use-case integration tests:
   - Example: `pii-access-log.service.integration.spec.ts` → `features/pii-management/log-pii-access/log-pii-access.use-case.integration.spec.ts`

### 8. Update Main Entry Point and Server Setup

1. **Update `main.ts`** to use the consolidated bootstrap with mediator:
   ```typescript
   // main.ts
   import { createLogger } from './logging';
   import { createEventLogServiceContainer } from './bootstrap';
   import { createServer } from './adapters/http/server';
   import { buildEventRoutes } from './features/events/routes';
   import { buildEventTypeRoutes } from './features/event-types/routes';
   import { buildRetentionPolicyRoutes } from './features/retention-policies/routes';
   import { buildPiiManagementRoutes } from './features/pii-management/routes';
   import { buildHealthRoutes } from './features/health/routes';

   async function start() {
     const logger = createLogger();
     const config = getConfigFromEnvironment();
     
     // Create DI container with mediator
     const container = await createEventLogServiceContainer(logger, config);
     
     // Create Fastify server
     const fastify = createServer(logger);
     
     // Register feature routes, passing mediator to each
     await fastify.register(buildEventRoutes, { mediator: container.mediator, prefix: '/events' });
     await fastify.register(buildEventTypeRoutes, { mediator: container.mediator, prefix: '/event-types' });
     await fastify.register(buildRetentionPolicyRoutes, { mediator: container.mediator, prefix: '/retention-policies' });
     await fastify.register(buildPiiManagementRoutes, { mediator: container.mediator, prefix: '/pii' });
     await fastify.register(buildHealthRoutes, { mediator: container.mediator, prefix: '/health' });
     
     // Start service bus consumer if configured
     if (container.serviceBusConsumer) {
       await container.serviceBusConsumer.start();
       logger.info('✅ Service Bus consumer started');
     }
     
     // Start HTTP server
     await fastify.listen({ port: config.server.port, host: '0.0.0.0' });
     logger.info(`✅ Event Log Service started on port ${config.server.port}`);
   }

   start().catch(console.error);
   ```

2. **Remove old route registrations** from `adapters/http/routes/`

3. **Verify health check routes** are properly registered (these can remain in `features/health/`)

4. **Delete `di.ts`** completely - all DI is now in `bootstrap.ts`

## Feature Mapping Guide

### Events Feature (`features/events/`)
- `searchEvents()` → `search-events/`
- `getEventById()` → `get-event/`
- `getEventAggregate()` → `get-aggregate/`
- `getPiiAccessLogs()` → `pii-access-logs/` (or move to pii-management)

### Event Types Feature (`features/event-types/`)
- `createEventType()` → `create-event-type/`
- `updateEventType()` → `update-event-type/`
- `deleteEventType()` → `delete-event-type/`
- `getEventTypes()` → `get-event-types/`

### Retention Policies Feature (`features/retention-policies/`)
- `createRetentionPolicy()` → `create-retention-policy/`
- `getRetentionPolicy()` → `get-retention-policy/`
- `listRetentionPolicies()` → `list-retention-policies/`
- `updateRetentionPolicy()` → `update-retention-policy/`
- `deleteRetentionPolicy()` → `delete-retention-policy/`
- `setDefaultRetentionPolicy()` → `set-default-retention-policy/`

### PII Management Feature (`features/pii-management/`)
- `processErasureRequest()` → `process-erasure-request/`
- `exportPersonalData()` → `export-personal-data/`
- `getPiiAccessLog()` → `get-pii-access-log/`
- `updateRetentionPolicy()` → `update-pii-retention-policy/`
- `getClassificationRules()` → `get-classification-rules/`
- `createClassificationRule()` → `create-classification-rule/`
- `updateClassificationRule()` → `update-classification-rule/`
- `deleteClassificationRule()` → `delete-classification-rule/`

## Implementation Checklist

- [ ] **Eliminate EventLogAuthorizationClient** completely:
  - [ ] Move each authorization method to a private static method in the relevant use case
  - [ ] Update use case `Deps` to include `authorizationService: IAuthorizationService` instead of `authorizationClient`
  - [ ] Call private static authorization methods from `handle` method
  - [ ] Delete `infrastructure/authorization/authorization-client.ts`
  - [ ] Remove `IEventLogAuthorizationClient` interface from `domain/interfaces/`
- [ ] Identify and extract shared service methods into domain interfaces and infrastructure implementations
- [ ] Create feature folder structure for all features
- [ ] Create service-level `features/use-cases.ts` aggregator that combines all feature use cases
- [ ] Create `use-cases.ts` for each feature with KeyedUseCase pattern:
  - [ ] Define `Ctx`, `Deps` types
  - [ ] Define `BuiltUseCases` tuple with factory return types
  - [ ] Derive `AllUseCases`, `UseCaseKey`, `UseCaseMap` types
  - [ ] Implement `runtimeUseCases()` factory function
- [ ] Decompose each service into individual KeyedUseCase implementations:
  - [ ] Define unique string literal `key` for each use case
  - [ ] Implement `KeyedUseCase<Ctx, typeof key, Request, Response>` interface
  - [ ] Provide `handle: Handler<Ctx, Request, Response>` method
  - [ ] Create factory function `make{UseCaseName}(deps: Deps)`
  - [ ] Define `Request` and `Response` types
  - [ ] Add private static authorization methods if use case requires authorization
- [ ] Move and refactor each route to its use-case folder with mediator pattern
- [ ] Update routes to use `FastifyPluginCallback` with mediator in options
- [ ] Routes execute use cases via `mediator.execute(key, ctx, request)`
- [ ] Embed or consolidate schemas (prefer embedding in route files)
- [ ] Create shared.schema.ts files only where truly needed
- [ ] Extract and co-locate all tests with their implementations
- [ ] Generate feature index.ts and routes.ts files using `FastifyPluginCallback` pattern
- [ ] Consolidate `di.ts` into `bootstrap.ts` with mediator setup
- [ ] Create `buildMediator()` function that uses service-level `runtimeUseCases()`
- [ ] Create `createEventLogServiceContainer()` function for DI initialization
- [ ] Update `main.ts` to use consolidated bootstrap and register routes with mediator
- [ ] Remove old service files from `app/services/`
- [ ] Remove old route files from `adapters/http/routes/`
- [ ] Remove old schema files from `adapters/http/schemas/`
- [ ] Delete `di.ts` file completely
- [ ] Verify all Entity<T> response patterns match attachment-svc
- [ ] Update imports across the codebase
- [ ] Run tests to ensure nothing broke
- [ ] Update README.md to reflect new architecture

## Quality Standards

- **Follow attachment-svc patterns exactly** for consistency
- **Use KeyedUseCase pattern** - All use cases implement `KeyedUseCase` with unique string literal keys
- **Use mediator pattern** - All routes invoke use cases via `mediator.execute(key, ctx, request)`
- **Service-level aggregation** - Create `features/use-cases.ts` that combines all feature use cases
- **Tuple-based type derivation** - Use tuple with `as const` to preserve literal key types
- **Factory functions** - Each use case has `make{UseCaseName}(deps)` factory
- **Authorization in use cases** - Use private static methods in use cases with `IAuthorizationService` (NOT centralized authorization client)
- **Consolidate DI in bootstrap** - No separate `di.ts`, all dependency setup in `bootstrap.ts`
- **Maintain test coverage** - every use case and route must have tests
- **Preserve all business logic** - no functionality should be lost
- **Keep authorization** - all auth checks must remain (moved to private static methods in use cases)
- **Maintain tenant isolation** - all tenant boundary enforcement must be preserved
- **Use named exports** - no default exports
- **TypeScript strict mode** - all code must type-check
- **Co-locate related files** - routes, use cases, tests, and schemas belong together
- **Extract shared logic** - prevent duplication by creating infrastructure services for shared utility methods

## Reference Files

Key files to reference from `attachment-svc`:
- `features/attachments/` - Complete feature structure
- `features/attachments/use-cases.ts` - Feature-level use case aggregation with KeyedUseCase tuple pattern
- `features/use-cases.ts` - **Service-level use case aggregation** combining all features
- `features/attachments/routes.ts` - Route registration with `FastifyPluginCallback` and mediator
- `features/attachments/create-attachment/create-attachment.use-case.ts` - KeyedUseCase implementation with `key`, `handle`, and factory function
- `features/attachments/create-attachment/create-attachment.route.ts` - Route with `mediator.execute(key, ctx, request)`
- `features/attachments/get-attachment/get-attachment.route.ts` - Entity<T> response pattern
- `domain/interfaces/url-generator.interface.ts` - Shared service interface pattern (use for PII handler)
- `infrastructure/services/url-generator/azure-storage-url-generator.ts` - Shared service implementation pattern
- `bootstrap.ts` - **Consolidated DI container with service-level mediator setup**
- `tests/server-factory.ts` - Testing utilities

Key files from existing `event-log-svc`:
- `features/events/use-cases.ts` - **Existing KeyedUseCase implementation** (already following the correct pattern!)
- `bootstrap.ts` - Current mediator setup (needs consolidation from `di.ts`)

## Success Criteria

1. **Zero breaking changes** - All existing API contracts maintained except return types for endpoints. See AttachmentResponseSchemaDTO for an example that returns object specific data in the attributes field.
2. **All tests pass** - 100% of existing tests continue to pass
3. **Feature isolation** - Each feature is self-contained with its own use-cases.ts
4. **Mediator pattern** - All routes use mediator.execute() to invoke use cases
5. **Consolidated bootstrap** - Single `bootstrap.ts` with DI and mediator setup, no separate `di.ts`
6. **Consistent patterns** - Code matches attachment-svc style throughout
7. **Type safety** - No `any` types, full TypeScript coverage
8. **Documentation updated** - README reflects new architecture
9. **No code duplication** - Shared logic extracted into reusable services

---

**Note**: This is a significant refactoring. Work feature-by-feature, ensuring tests pass after each feature migration before moving to the next one. Start with the simplest feature (likely `event-types`) to establish the pattern.
