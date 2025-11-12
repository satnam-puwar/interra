# Refactor Event Log Service to Match Attachment Service Architecture

## 📋 Overview

Refactor the `event-log-svc` to follow the feature-based architectural patterns and coding standards established in `attachment-svc`. This involves restructuring from a service-layer architecture to a use-case-driven feature architecture with a mediator pattern.

## 🎯 Objectives

- Migrate from centralized service classes to single-purpose use cases
- Adopt the mediator pattern for clean orchestration
- Consolidate DI setup into a single `bootstrap.ts` file
- Co-locate related files (routes, schemas, use cases, tests)
- Eliminate the authorization client wrapper in favor of direct use of `IAuthorizationService`
- Extract shared utility methods into dedicated infrastructure services

## 📂 Current Architecture

```
event-log-svc/
├── app/services/              # ❌ Generic service classes
│   ├── event.service.ts
│   ├── event-type.service.ts
│   ├── retention-policy.service.ts
│   ├── pii-access-log.service.ts
│   └── pii-classification.service.ts
├── adapters/http/
│   ├── routes/                # ❌ Centralized routes
│   └── schemas/               # ❌ Centralized schemas
└── di.ts                      # ❌ Separate DI file
```

## 🎯 Target Architecture

```
event-log-svc/
├── features/                  # ✅ Feature-based organization
│   ├── events/
│   │   ├── {use-case-name}/
│   │   │   ├── {use-case-name}.use-case.ts
│   │   │   ├── {use-case-name}.use-case.spec.ts
│   │   │   ├── {use-case-name}.route.ts
│   │   │   └── {use-case-name}.route.spec.ts
│   │   ├── use-cases.ts       # ✅ Feature use case aggregator
│   │   └── routes.ts          # ✅ Feature route aggregator
│   ├── event-types/
│   ├── retention-policies/
│   ├── pii-management/
│   └── use-cases.ts           # ✅ Service-level use case aggregator
└── bootstrap.ts               # ✅ Consolidated DI + mediator
```

## 📚 Reference Implementation

All patterns should follow `attachment-svc` as the reference implementation:

- **Use Case Pattern**: `features/attachments/create-attachment/create-attachment.use-case.ts`
- **Route Pattern**: `features/attachments/create-attachment/create-attachment.route.ts`
- **Feature Aggregator**: `features/attachments/use-cases.ts`
- **Service Aggregator**: `features/use-cases.ts`
- **Bootstrap Setup**: `bootstrap.ts`
- **Shared Services**: `domain/interfaces/url-generator.interface.ts` + `infrastructure/services/url-generator/`

## 🔧 Key Implementation Patterns

### 1. KeyedUseCase Pattern

Every use case must follow this structure:

```typescript
// features/{feature}/{use-case}/{use-case}.use-case.ts
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';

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
  authorizationService: IAuthorizationService;
  piiHandler: IPiiHandler;
};

export class GetEvent implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId } = ctx;
    const { eventLogRepository, authorizationService, piiHandler } = this.deps;

    // Authorization via private static method
    await GetEvent.enforceEventRead(principal, request.eventId, resolvedTenantId, authorizationService);

    const event = await eventLogRepository.findById(request.eventId, resolvedTenantId);
    const processedEvent = piiHandler.applyPIIHandling(event, request.piiLevel ?? 'masked');

    return { event: processedEvent };
  };

  // Private static method for authorization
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

// Factory function
export const makeGetEvent = (deps: Deps): GetEvent => new GetEvent(deps);
```

### 2. Mediator Route Pattern

Routes execute use cases via the mediator:

```typescript
// features/{feature}/{use-case}/{use-case}.route.ts
import { extractCtxFromRequest } from '@intterra/http';
import type { EventLogServiceMediator } from '@src/bootstrap';
import type { FastifyPluginCallback } from 'fastify';

export interface GetEventOptions {
  mediator: EventLogServiceMediator;
}

export const getEventRoute: FastifyPluginCallback<GetEventOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route({
    method: 'GET',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Events'],
      summary: 'Get event by ID',
      params: Type.Object({ id: Type.String({ format: 'uuid' }) }),
      response: { 200: EventResponseSchema },
    },
    config: {
      auth: {
        requires: [{
          action: 'event:read',
          resource: req => describeResource(req, 'event', SERVICE_NAME),
        }],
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

### 3. Feature Use Case Aggregator

```typescript
// features/{feature}/use-cases.ts
import type { Ctx } from '@intterra/event-log';
import { makeGetEvent, type Deps as GetDeps } from './get-event/get-event.use-case';
import { makeSearchEvents, type Deps as SearchDeps } from './search-events/search-events.use-case';

export type Ctx = Ctx;
export type Deps = GetDeps & SearchDeps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeGetEvent>,
  ReturnType<typeof makeSearchEvents>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeGetEvent(deps), makeSearchEvents(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];
export type UseCaseMap = { [P in UseCaseKey]: Extract<AllUseCases, { key: P }> };

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
```

### 4. Service-Level Use Case Aggregator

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
// ... other feature imports

export type Ctx = CommonContext;
export type Deps = EventsDeps & EventTypesDeps /* & ... */;

export type AllUseCases = EventsBuiltUseCases[number] | EventTypesBuiltUseCases[number] /* | ... */;
export type UseCaseKey = AllUseCases['key'];
export type UseCaseMap = { [P in UseCaseKey]: Extract<AllUseCases, { key: P }> };

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [...eventsRuntimeUseCases(deps), ...eventTypesRuntimeUseCases(deps), /* ... */];
}
```

### 5. Consolidated Bootstrap

```typescript
// bootstrap.ts
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import { runtimeUseCases, type Ctx, type Deps, type UseCaseKey, type UseCaseMap } from './features/use-cases';

export type EventLogServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

export function buildMediator(deps: Deps): EventLogServiceMediator {
  const useCases = runtimeUseCases(deps);
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [createLoggingMiddleware(), createTimingMiddleware()],
  });
}

export interface EventLogServiceDIContainer extends Deps {
  database: Kysely<EventLogDatabase>;
  mediator: EventLogServiceMediator;
}

export async function createEventLogServiceContainer(
  logger: BaseLogger,
  config: ServiceConfig,
): Promise<EventLogServiceDIContainer> {
  // Database setup
  const db = new Kysely<EventLogDatabase>({ /* ... */ });

  // Authorization setup
  const authorizationService: IAuthorizationService = /* ... */;

  // Create repositories
  const eventLogRepository = new PgEventLogRepository(db);
  const eventTypeRepository = new PgEventTypeRepository(db);
  // ... other repositories

  // Create shared infrastructure services
  const piiHandler = new PiiHandlerService();
  // ... other services

  // Build dependencies
  const deps: Deps = {
    eventLogRepository,
    eventTypeRepository,
    authorizationService,
    piiHandler,
    // ... all dependencies
  };

  // Build mediator
  const mediator = buildMediator(deps);

  return { ...deps, database: db, mediator };
}
```

## 🗺️ Feature Mapping

### Events Feature (`features/events/`)
- `searchEvents()` → `search-events/`
- `getEventById()` → `get-event/`
- `getEventAggregate()` → `get-aggregate/`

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

## 🔑 Critical Requirements

### 1. Eliminate EventLogAuthorizationClient

**IMPORTANT**: The `EventLogAuthorizationClient` wrapper must be completely removed. Authorization should be handled directly via `IAuthorizationService` using private static methods in use cases.

**Steps**:
1. For each authorization method in `EventLogAuthorizationClient`:
   - Move logic to a private static method in the relevant use case
   - Accept `IAuthorizationService` as the last parameter
   - Name descriptively (e.g., `enforceEventRead`, `enforceEventTypeCreate`)
2. Update use case `Deps` to include `authorizationService: IAuthorizationService`
3. Call private static methods from the use case's `handle` method
4. Delete `infrastructure/authorization/authorization-client.ts`
5. Remove `IEventLogAuthorizationClient` interface from `domain/interfaces/`

**Pattern Reference**: `attachment-svc/features/attachments/create-attachment/create-attachment.use-case.ts` (lines 166-194)

### 2. Extract Shared Service Methods

When service implementations have private static methods used across multiple use cases, extract them into dedicated services:

**Pattern to Follow**:
1. Create interface in `domain/interfaces/` (e.g., `pii-handler.interface.ts`)
2. Implement in `infrastructure/services/` (e.g., `pii-handler/pii-handler.service.ts`)
3. Register in `bootstrap.ts` DI container
4. Inject into use cases that need the functionality

**Example**: Extract PII handling methods from `EventService`:
- `applyPIIHandling()`
- `maskPIIFields()`
- `applyMasking()`

**Pattern Reference**: `attachment-svc/domain/interfaces/url-generator.interface.ts` + `infrastructure/services/url-generator/`

### 3. Remove `di.ts` File

The separate `di.ts` file must be completely removed and its functionality consolidated into `bootstrap.ts`:
- All dependency initialization moves to `createEventLogServiceContainer()`
- All type definitions move to `bootstrap.ts`
- No Fastify decorator patterns
- All dependencies injected via mediator

## ✅ Implementation Checklist

### Phase 1: Setup and Preparation
- [ ] Create `features/` directory structure
- [ ] Create shared infrastructure services
  - [ ] Extract `PiiHandlerService` from `EventService`
  - [ ] Create `domain/interfaces/pii-handler.interface.ts`
  - [ ] Create `infrastructure/services/pii-handler/pii-handler.service.ts`

### Phase 2: Eliminate Authorization Client
- [ ] Identify all authorization methods in `EventLogAuthorizationClient`
- [ ] For each use case requiring authorization:
  - [ ] Create private static authorization method
  - [ ] Update `Deps` to use `IAuthorizationService`
  - [ ] Call private static method from `handle`
- [ ] Delete `infrastructure/authorization/authorization-client.ts`
- [ ] Remove `IEventLogAuthorizationClient` from `domain/interfaces/`

### Phase 3: Feature Migration

#### Events Feature
- [ ] Create `features/events/` directory
- [ ] Decompose `EventService` methods into use cases:
  - [ ] `search-events/search-events.use-case.ts`
  - [ ] `get-event/get-event.use-case.ts`
  - [ ] `get-aggregate/get-aggregate.use-case.ts`
- [ ] Migrate routes to feature folders with mediator pattern
- [ ] Create `features/events/use-cases.ts` aggregator
- [ ] Create `features/events/routes.ts` aggregator
- [ ] Extract and co-locate tests
- [ ] Create `features/events/index.ts`

#### Event Types Feature
- [ ] Create `features/event-types/` directory
- [ ] Decompose `EventTypeService` methods into use cases:
  - [ ] `create-event-type/create-event-type.use-case.ts`
  - [ ] `update-event-type/update-event-type.use-case.ts`
  - [ ] `delete-event-type/delete-event-type.use-case.ts`
  - [ ] `get-event-types/get-event-types.use-case.ts`
- [ ] Migrate routes with mediator pattern
- [ ] Create feature aggregators (`use-cases.ts`, `routes.ts`)
- [ ] Extract and co-locate tests
- [ ] Create `features/event-types/index.ts`

#### Retention Policies Feature
- [ ] Create `features/retention-policies/` directory
- [ ] Decompose `RetentionPolicyService` methods into use cases:
  - [ ] `create-retention-policy/create-retention-policy.use-case.ts`
  - [ ] `get-retention-policy/get-retention-policy.use-case.ts`
  - [ ] `list-retention-policies/list-retention-policies.use-case.ts`
  - [ ] `update-retention-policy/update-retention-policy.use-case.ts`
  - [ ] `delete-retention-policy/delete-retention-policy.use-case.ts`
  - [ ] `set-default-retention-policy/set-default-retention-policy.use-case.ts`
- [ ] Migrate routes with mediator pattern
- [ ] Create feature aggregators
- [ ] Extract and co-locate tests
- [ ] Create `features/retention-policies/index.ts`

#### PII Management Feature
- [ ] Create `features/pii-management/` directory
- [ ] Decompose PII services into use cases:
  - [ ] `process-erasure-request/process-erasure-request.use-case.ts`
  - [ ] `export-personal-data/export-personal-data.use-case.ts`
  - [ ] `get-pii-access-log/get-pii-access-log.use-case.ts`
  - [ ] `update-pii-retention-policy/update-pii-retention-policy.use-case.ts`
  - [ ] `get-classification-rules/get-classification-rules.use-case.ts`
  - [ ] `create-classification-rule/create-classification-rule.use-case.ts`
  - [ ] `update-classification-rule/update-classification-rule.use-case.ts`
  - [ ] `delete-classification-rule/delete-classification-rule.use-case.ts`
- [ ] Migrate routes with mediator pattern
- [ ] Create feature aggregators
- [ ] Extract and co-locate tests
- [ ] Create `features/pii-management/index.ts`

### Phase 4: Service-Level Integration
- [ ] Create `features/use-cases.ts` service-level aggregator
- [ ] Import all feature use case aggregators
- [ ] Combine all `Deps` types
- [ ] Combine all `AllUseCases` types
- [ ] Implement `runtimeUseCases()` factory

### Phase 5: Bootstrap Consolidation
- [ ] Create new `bootstrap.ts` file (if not exists)
- [ ] Import service-level use case aggregator
- [ ] Define `EventLogServiceMediator` type
- [ ] Implement `buildMediator(deps)` function
- [ ] Define `EventLogServiceDIContainer` interface
- [ ] Implement `createEventLogServiceContainer()` function
- [ ] Move all DI logic from `di.ts` to `bootstrap.ts`
- [ ] Delete `di.ts` file

### Phase 6: Main Entry Point Update
- [ ] Update `main.ts` to use consolidated bootstrap
- [ ] Register all feature routes with mediator
- [ ] Remove old service registrations
- [ ] Verify health check routes

### Phase 7: Cleanup
- [ ] Delete old service files from `app/services/`
- [ ] Delete old route files from `adapters/http/routes/`
- [ ] Delete old schema files from `adapters/http/schemas/`
- [ ] Update all imports across codebase
- [ ] Remove unused interfaces

### Phase 8: Testing and Validation
- [ ] Run all unit tests: `pnpm test`
- [ ] Run all integration tests
- [ ] Verify all routes work with mediator
- [ ] Test authorization still works correctly
- [ ] Verify tenant isolation is preserved
- [ ] Check type safety (no `any` types)
- [ ] Run linter: `pnpm lint`
- [ ] Run type check: `pnpm type-check`

### Phase 9: Documentation
- [ ] Update `services/event-log-svc/README.md`
- [ ] Document new architecture
- [ ] Update API documentation if needed
- [ ] Verify all JSDoc comments are accurate

## 🎯 Success Criteria

1. **✅ Zero Breaking Changes**: All existing API contracts maintained
2. **✅ All Tests Pass**: 100% of existing tests continue to pass
3. **✅ Feature Isolation**: Each feature is self-contained with its own use-cases.ts
4. **✅ Mediator Pattern**: All routes use `mediator.execute()` to invoke use cases
5. **✅ Consolidated Bootstrap**: Single `bootstrap.ts` with DI and mediator setup
6. **✅ No Authorization Client**: Direct use of `IAuthorizationService` via private static methods
7. **✅ Consistent Patterns**: Code matches `attachment-svc` style throughout
8. **✅ Type Safety**: No `any` types, full TypeScript coverage
9. **✅ Documentation Updated**: README reflects new architecture
10. **✅ No Code Duplication**: Shared logic extracted into reusable services

## 📖 Reference Files

**From `attachment-svc`:**
- `features/attachments/` - Complete feature structure
- `features/attachments/use-cases.ts` - Feature-level aggregation
- `features/use-cases.ts` - **Service-level aggregation**
- `features/attachments/routes.ts` - Route registration
- `features/attachments/create-attachment/create-attachment.use-case.ts` - Use case pattern
- `features/attachments/create-attachment/create-attachment.route.ts` - Route pattern
- `domain/interfaces/url-generator.interface.ts` - Shared service interface
- `infrastructure/services/url-generator/` - Shared service implementation
- `bootstrap.ts` - **Consolidated DI and mediator setup**

## ⚠️ Important Notes

- **Work feature-by-feature**: Migrate one feature at a time, ensuring tests pass before moving to the next
- **Start simple**: Begin with `event-types` feature as it's likely the simplest
- **Preserve business logic**: No functionality should be lost during refactoring
- **Maintain authorization**: All auth checks must remain (moved to private static methods)
- **Keep tenant isolation**: All tenant boundary enforcement must be preserved
- **Co-locate tests**: Tests must be co-located with their implementations
- **No default exports**: Use named exports throughout
- **TypeScript strict mode**: All code must type-check with strict mode enabled

## 🔗 Related Documents

- [Original Refactor Guide](./refactor-guide.md) - Complete technical specification
- [Attachment Service Code](../../attachment-svc/) - Reference implementation
- [Repository Custom Instructions](/.github/copilot-instructions.md) - Architecture patterns

---

**Estimated Effort**: Large (2-3 weeks)  
**Priority**: High  
**Type**: Refactoring  
**Area**: Event Log Service
