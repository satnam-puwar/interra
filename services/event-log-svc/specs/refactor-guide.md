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

1. **Create a dedicated use case** in `features/{feature-name}/{operation}-{entity}/`
   - Example: `EventService.searchEvents()` → `features/events/search-events/search-events.use-case.ts`
   - Example: `EventService.getEventById()` → `features/events/get-event/get-event.use-case.ts`
   - Example: `RetentionPolicyService.createPolicy()` → `features/retention-policies/create-retention-policy/create-retention-policy.use-case.ts`

2. **Extract the business logic** from the service method into the use case
   - Keep repository interactions
   - Maintain authorization checks
   - Preserve validation logic
   - **Extract shared utility methods** into dedicated services (see section 2.1)

3. **Create use-case tests** by extracting relevant test cases from `*.service.spec.ts`
   - File: `{use-case-name}.use-case.spec.ts`
   - Co-locate with use case implementation

#### 2.1. Extract Shared Service Methods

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
   - Add to `di.ts` for global availability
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
export class GetEventUseCase {
  constructor(
    private readonly eventLogRepository: IEventLogRepository,
    private readonly piiHandler: IPiiHandler,
    private readonly authorizationClient: EventLogAuthorizationClient,
  ) {}

  async execute(id: string, principal: Principal, piiLevel = 'masked'): Promise<EventLog> {
    await this.authorizationClient.enforceEventRead(principal, id, principal.tenantId);
    const event = await this.eventLogRepository.findById(id, principal.tenantId);
    return this.piiHandler.applyPIIHandling(event, piiLevel);
  }
}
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
   - Extract context from request using `extractCtxFromRequest(req)`
   - **Pattern Reference**: `attachment-svc/features/attachment-links/create-attachment-link/create-attachment-link.route.ts`

3. **Route Structure with Mediator**:
   ```typescript
   // features/events/get-event/get-event.route.ts
   import { extractCtxFromRequest } from '@intterra/http';
   import type { EventLogServiceMediator } from '@src/bootstrap';
   import type { FastifyPluginCallback } from 'fastify';

   export interface GetEventOptions {
     mediator: EventLogServiceMediator;
   }

   export const getEventRoute: FastifyPluginCallback<GetEventOptions> = (
     fastify,
     opts,
     done,
   ) => {
     fastify.route({
       method: 'GET',
       url: '/events/:id',
       preHandler: [tenantResolutionMiddleware],
       schema: { /* ... */ },
       config: { auth: { /* ... */ } },
       handler: async (req, reply) => {
         const { id } = req.params;
         const { mediator } = opts;
         const ctx = extractCtxFromRequest(req);

         const event = await mediator.execute('event.get', ctx, {
           id,
           piiLevel: req.query.pii_level || 'masked',
         });

         return reply.send(mapEventToResponseDTO(event));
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
import type { FastifyInstance } from 'fastify';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { createRetentionPolicyRoute } from './create-retention-policy/create-retention-policy.route';
import { getRetentionPolicyRoute } from './get-retention-policy/get-retention-policy.route';
// ... other routes

export async function registerRetentionPolicyRoutes(
  fastify: FastifyInstance,
  mediator: EventLogServiceMediator,
): Promise<void> {
  await fastify.register(createRetentionPolicyRoute, { mediator });
  await fastify.register(getRetentionPolicyRoute, { mediator });
  // ... other routes
}
```

#### `use-cases.ts` - Strongly Typed Use-Case Registry with Mediator

Each feature needs a `use-cases.ts` file that defines:
1. **Context type** (`Ctx`) - The request context passed to use cases
2. **Dependencies type** (`Deps`) - Infrastructure dependencies for use cases
3. **Use-case map types** - Type definitions for each use case
4. **Runtime use cases** - Factory function that creates use case instances
5. **Use-case keys** - String literal union of all use case keys

```typescript
// Example: features/retention-policies/use-cases.ts
import type { Principal } from '@intterra/authz';
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { IRetentionPolicyRepository } from '@domain/repositories/retention-policy.repo';
import type { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';
import { CreateRetentionPolicyUseCase } from './create-retention-policy/create-retention-policy.use-case';
import { GetRetentionPolicyUseCase } from './get-retention-policy/get-retention-policy.use-case';
// ... other use case imports

// Context passed to every use case execution
export interface Ctx {
  principal: Principal;
  resolvedTenantId: UUID;
}

// Dependencies required by use cases
export interface Deps {
  retentionPolicyRepository: IRetentionPolicyRepository;
  authorizationClient: EventLogAuthorizationClient;
  // ... other dependencies
}

// Use case map with typed execute signatures
export interface RetentionPolicyUseCaseMap {
  'retention-policy.create': {
    execute(ctx: Ctx, params: CreateRetentionPolicyParams): Promise<RetentionPolicy>;
  };
  'retention-policy.get': {
    execute(ctx: Ctx, params: GetRetentionPolicyParams): Promise<RetentionPolicy>;
  };
  // ... other use cases
}

// String literal union of all use case keys
export type RetentionPolicyUseCaseKey = keyof RetentionPolicyUseCaseMap;

// Factory function to create runtime use case instances
export function runtimeUseCases(deps: Deps): RetentionPolicyUseCaseMap {
  return {
    'retention-policy.create': new CreateRetentionPolicyUseCase(
      deps.retentionPolicyRepository,
      deps.authorizationClient,
    ),
    'retention-policy.get': new GetRetentionPolicyUseCase(
      deps.retentionPolicyRepository,
      deps.authorizationClient,
    ),
    // ... other use cases
  };
}
```

**Pattern Reference**: `attachment-svc/features/attachments/use-cases.ts` and `event-log-svc/features/events/use-cases.ts` (existing implementation)

### 5. Consolidate Dependency Injection into Bootstrap

**IMPORTANT**: The `di.ts` file will be **removed** and its functionality consolidated into `bootstrap.ts`.

#### 5.1. Create `bootstrap.ts` with Mediator and DI Container

The `bootstrap.ts` file should:
1. Define the **Mediator type** for the service
2. Provide a **`buildMediator()`** function that creates the mediator with use cases
3. Define a **DI Container interface** that extends `Deps` from use cases
4. Provide a **`createEventLogServiceContainer()`** function for initializing all dependencies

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
} from '@intterra/shared-domain/mediator';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { BaseLogger } from 'pino';

// Import all feature use-case types and runtime factories
import {
  runtimeUseCases as eventUseCases,
  type Ctx,
  type Deps as EventDeps,
  type UseCaseKey as EventUseCaseKey,
  type UseCaseMap as EventUseCaseMap,
} from './features/events/use-cases';
import {
  runtimeUseCases as eventTypeUseCases,
  type UseCaseKey as EventTypeUseCaseKey,
  type UseCaseMap as EventTypeUseCaseMap,
} from './features/event-types/use-cases';
// ... import other features

// Import repositories, services, clients
import type { EventLogDatabase } from '@infrastructure/database/database';
import { KyselyEventLogRepository } from '@infrastructure/repositories/kysely-event-log.repo';
import { KyselyEventTypeRepository } from '@infrastructure/repositories/kysely-event-type.repo';
import { EventLogAuthorizationClient } from '@infrastructure/authorization/authorization-client';
import { PiiHandlerService } from '@infrastructure/services/pii-handler/pii-handler.service';
// ... other imports

/** Combined use-case map for all features */
export type UseCaseMap = EventUseCaseMap & EventTypeUseCaseMap /* & ... */;

/** Combined use-case key union */
export type UseCaseKey = EventUseCaseKey | EventTypeUseCaseKey /* | ... */;

/** Concrete mediator type for this service */
export type EventLogServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

/** Build and return the mediator instance for this service */
export function buildMediator(deps: Deps): EventLogServiceMediator {
  const useCases = {
    ...eventUseCases(deps),
    ...eventTypeUseCases(deps),
    // ... other feature use cases
  };

  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [createLoggingMiddleware(), createTimingMiddleware()],
  });
}

/** Complete dependency container interface */
export interface EventLogServiceDIContainer extends Deps {
  database: Kysely<EventLogDatabase>;
  mediator: EventLogServiceMediator;
  serviceBusConsumer?: ServiceBusConsumer;
}

/** Dependencies required by all use cases */
export interface Deps {
  // Repositories
  eventLogRepository: IEventLogRepository;
  eventTypeRepository: IEventTypeRepository;
  retentionPolicyRepository: IRetentionPolicyRepository;
  piiAccessLogRepository: IPIIAccessLogRepository;
  piiClassificationRuleRepository: IPIIClassificationRuleRepository;
  eventLogProcessingRepository: IEventLogProcessingRepository;

  // Infrastructure services
  authorizationService: IAuthorizationService;
  authorizationClient: EventLogAuthorizationClient;
  piiHandler: IPiiHandler;
  // ... other shared services
}

/** Create and configure the DI container */
export async function createEventLogServiceContainer(
  logger: BaseLogger,
): Promise<EventLogServiceDIContainer> {
  // Database setup
  const dbConfig = getDatabaseConfig();
  const db = new Kysely<EventLogDatabase>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        host: dbConfig.host,
        port: dbConfig.port,
        user: dbConfig.user,
        password: dbConfig.password,
        database: dbConfig.database,
        max: dbConfig.maxConnections,
      }),
    }),
    plugins: [new CamelCasePlugin()],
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
  const eventLogRepository = new KyselyEventLogRepository(db);
  const eventTypeRepository = new KyselyEventTypeRepository(db);
  const retentionPolicyRepository = new KyselyRetentionPolicyRepository(db);
  const piiAccessLogRepository = new KyselyPIIAccessLogRepository(db);
  const piiClassificationRuleRepository = new KyselyPIIClassificationRuleRepository(db);
  const eventLogProcessingRepository = new KyselyEventLogProcessingRepository(db);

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
  let serviceBusConsumer: ServiceBusConsumer | undefined;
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

#### 5.2. Update Main Entry Point

In `main.ts`, use the consolidated bootstrap:

```typescript
// main.ts
import { createEventLogServiceContainer } from './bootstrap';

async function start() {
  const logger = createLogger();
  const container = await createEventLogServiceContainer(logger);
  
  const fastify = createFastifyServer(logger);
  
  // Register routes with mediator
  await registerEventRoutes(fastify, container.mediator);
  await registerEventTypeRoutes(fastify, container.mediator);
  await registerRetentionPolicyRoutes(fastify, container.mediator);
  await registerPiiManagementRoutes(fastify, container.mediator);
  
  // Start service bus consumer if configured
  if (container.serviceBusConsumer) {
    await container.serviceBusConsumer.start();
  }
  
  await fastify.listen({ port: 3003, host: '0.0.0.0' });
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
   import { registerEventRoutes } from './features/events/routes';
   import { registerEventTypeRoutes } from './features/event-types/routes';
   import { registerRetentionPolicyRoutes } from './features/retention-policies/routes';
   import { registerPiiManagementRoutes } from './features/pii-management/routes';
   import { registerHealthRoutes } from './features/health/routes';

   async function start() {
     const logger = createLogger();
     
     // Create DI container with mediator
     const container = await createEventLogServiceContainer(logger);
     
     // Create Fastify server
     const fastify = createServer(logger);
     
     // Register feature routes, passing mediator to each
     await fastify.register(registerEventRoutes, { mediator: container.mediator });
     await fastify.register(registerEventTypeRoutes, { mediator: container.mediator });
     await fastify.register(registerRetentionPolicyRoutes, { mediator: container.mediator });
     await fastify.register(registerPiiManagementRoutes, { mediator: container.mediator });
     await fastify.register(registerHealthRoutes);
     
     // Start service bus consumer if configured
     if (container.serviceBusConsumer) {
       await container.serviceBusConsumer.start();
       logger.info('✅ Service Bus consumer started');
     }
     
     // Start HTTP server
     await fastify.listen({ port: 3003, host: '0.0.0.0' });
     logger.info('✅ Event Log Service started on port 3003');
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

- [ ] Identify and extract shared service methods into domain interfaces and infrastructure implementations
- [ ] Create feature folder structure for all features
- [ ] Create `use-cases.ts` for each feature with `Ctx`, `Deps`, `UseCaseMap`, `UseCaseKey`, and `runtimeUseCases()`
- [ ] Decompose each service into individual use cases
- [ ] Move and refactor each route to its use-case folder with mediator pattern
- [ ] Update routes to use `FastifyPluginCallback` with mediator in options
- [ ] Embed or consolidate schemas (prefer embedding in route files)
- [ ] Create shared.schema.ts files only where truly needed
- [ ] Extract and co-locate all tests with their implementations
- [ ] Generate feature index.ts and routes.ts files
- [ ] Consolidate `di.ts` into `bootstrap.ts` with mediator setup
- [ ] Create `buildMediator()` function that combines all feature use cases
- [ ] Create `createEventLogServiceContainer()` function for DI initialization
- [ ] Update `main.ts` to use consolidated bootstrap and pass mediator to routes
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
- **Use mediator pattern** - All routes invoke use cases via mediator.execute()
- **Consolidate DI in bootstrap** - No separate `di.ts`, all dependency setup in `bootstrap.ts`
- **Maintain test coverage** - every use case and route must have tests
- **Preserve all business logic** - no functionality should be lost
- **Keep authorization** - all auth checks must remain
- **Maintain tenant isolation** - all tenant boundary enforcement must be preserved
- **Use named exports** - no default exports
- **TypeScript strict mode** - all code must type-check
- **Co-locate related files** - routes, use cases, tests, and schemas belong together
- **Extract shared logic** - prevent duplication by creating infrastructure services for shared utility methods

## Reference Files

Key files to reference from `attachment-svc`:
- `features/attachments/` - Complete feature structure
- `features/attachments/use-cases.ts` - Use-case registry with mediator pattern (Ctx, Deps, UseCaseMap, runtimeUseCases)
- `features/attachments/routes.ts` - Route registration with mediator parameter
- `features/attachment-links/create-attachment-link/create-attachment-link.route.ts` - **Route with mediator pattern**
- `features/attachments/create-attachment/create-attachment.use-case.ts` - Use case implementation
- `features/attachments/get-attachment/get-attachment.route.ts` - Entity<T> response pattern
- `domain/interfaces/url-generator.interface.ts` - Shared service interface pattern
- `infrastructure/services/url-generator/azure-storage-url-generator.ts` - Shared service implementation pattern
- `bootstrap.ts` - **Consolidated DI container with mediator setup**
- `tests/server-factory.ts` - Testing utilities

Key files from existing `event-log-svc`:
- `features/events/use-cases.ts` - **Existing mediator pattern implementation** (already correct!)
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
