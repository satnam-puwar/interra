# Quick Reference Guide for Event Log Service Refactor

This is a condensed reference guide for implementing the refactor ticket. For complete details, see `REFACTOR_TICKET.md`.

## 🎯 Quick Summary

**Goal**: Migrate `event-log-svc` from service-layer architecture to feature-based use-case architecture matching `attachment-svc`.

**Key Changes**:
1. Services → Single-purpose use cases
2. Routes → Mediator pattern
3. DI → Consolidated bootstrap
4. Authorization → Private static methods (eliminate client wrapper)
5. Shared logic → Infrastructure services

## 📁 File Organization Pattern

```
features/
└── {feature-name}/
    ├── {use-case-name}/
    │   ├── {use-case-name}.use-case.ts       # Business logic
    │   ├── {use-case-name}.use-case.spec.ts  # Use case tests
    │   ├── {use-case-name}.route.ts          # HTTP handler
    │   └── {use-case-name}.route.spec.ts     # Route tests
    ├── use-cases.ts                          # Feature aggregator
    ├── routes.ts                             # Route aggregator
    └── index.ts                              # Feature exports
```

## 🔧 Essential Patterns

### Use Case Template

```typescript
export const key = 'feature.action' as const;
export type Request = { /* ... */ };
export type Response = { /* ... */ };
export type Deps = { /* repositories, services */ };

export class ActionFeature implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}
  
  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    // Authorization (private static method)
    await ActionFeature.enforceAction(ctx.principal, ctx.resolvedTenantId, this.deps.authorizationService);
    
    // Business logic
    const result = await this.deps.repository.doSomething(request);
    
    return { result };
  };
  
  private static async enforceAction(
    principal: Principal,
    tenantId: UUID,
    authorizationService: IAuthorizationService,
  ): Promise<void> {
    const resource: Resource = { /* ... */ };
    await authorizationService.enforceOrThrow(principal, 'action', resource);
  }
}

export const makeActionFeature = (deps: Deps): ActionFeature => new ActionFeature(deps);
```

### Route Template

```typescript
export interface ActionFeatureOptions {
  mediator: EventLogServiceMediator;
}

export const actionFeatureRoute: FastifyPluginCallback<ActionFeatureOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  
  fastify.route({
    method: 'POST',
    url: '/',
    schema: { /* TypeBox schemas */ },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const result = await mediator.execute('feature.action', ctx, request.body);
      return reply.send(result);
    },
  });
  done();
};
```

### Feature Use Cases Aggregator Template

```typescript
import type { Ctx } from '@intterra/event-log';
import { makeAction1, type Deps as Action1Deps } from './action1/action1.use-case';
import { makeAction2, type Deps as Action2Deps } from './action2/action2.use-case';

export type Ctx = Ctx;
export type Deps = Action1Deps & Action2Deps;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeAction1>,
  ReturnType<typeof makeAction2>,
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeAction1(deps), makeAction2(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];
export type UseCaseMap = { [P in UseCaseKey]: Extract<AllUseCases, { key: P }> };

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
```

### Feature Routes Aggregator Template

```typescript
import type { FastifyPluginCallback } from 'fastify';
import type { EventLogServiceMediator } from '@src/bootstrap';
import { action1Route } from './action1/action1.route';
import { action2Route } from './action2/action2.route';

export interface FeatureRoutesOptions {
  mediator: EventLogServiceMediator;
}

export const buildFeatureRoutes: FastifyPluginCallback<FeatureRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  fastify.register(action1Route, { mediator });
  fastify.register(action2Route, { mediator });
  done();
};
```

## 🗺️ Migration Mapping

| Current Service Method | Target Use Case |
|------------------------|----------------|
| `EventService.searchEvents()` | `features/events/search-events/` |
| `EventService.getEventById()` | `features/events/get-event/` |
| `EventTypeService.createEventType()` | `features/event-types/create-event-type/` |
| `RetentionPolicyService.createRetentionPolicy()` | `features/retention-policies/create-retention-policy/` |
| `PIIAccessLogService.getPiiAccessLog()` | `features/pii-management/get-pii-access-log/` |

(See `REFACTOR_TICKET.md` for complete mapping)

## 🔑 Critical Changes

### 1. Remove Authorization Client

**Old** (❌):
```typescript
export type Deps = {
  authorizationClient: EventLogAuthorizationClient;
};

// In use case
await this.deps.authorizationClient.enforceEventRead(principal, eventId, tenantId);
```

**New** (✅):
```typescript
export type Deps = {
  authorizationService: IAuthorizationService;
};

// In use case - call private static method
await GetEvent.enforceEventRead(principal, eventId, tenantId, this.deps.authorizationService);

// Private static method
private static async enforceEventRead(
  principal: Principal,
  eventId: string,
  tenantId: UUID,
  authorizationService: IAuthorizationService,
): Promise<void> {
  const resource: Resource = { /* ... */ };
  await authorizationService.enforceOrThrow(principal, 'read', resource);
}
```

### 2. Extract Shared Services

**Old** (❌):
```typescript
// In EventService
private static applyPIIHandling(event: EventLog, piiLevel: string): EventLog {
  // ... shared logic used by multiple methods
}
```

**New** (✅):
```typescript
// domain/interfaces/pii-handler.interface.ts
export interface IPiiHandler {
  applyPIIHandling(event: EventLog, piiLevel: 'masked' | 'partial' | 'decrypted'): EventLog;
}

// infrastructure/services/pii-handler/pii-handler.service.ts
export class PiiHandlerService implements IPiiHandler {
  applyPIIHandling(event: EventLog, piiLevel: 'masked' | 'partial' | 'decrypted'): EventLog {
    // ... implementation
  }
}

// In use case Deps
export type Deps = {
  piiHandler: IPiiHandler;
};
```

### 3. Consolidate DI

**Old** (❌):
```typescript
// di.ts
export interface EventLogServiceDIContainer { /* ... */ }
export async function createEventLogServiceDIContainer() { /* ... */ }
```

**New** (✅):
```typescript
// bootstrap.ts
import { runtimeUseCases, type Deps, type UseCaseKey, type UseCaseMap } from './features/use-cases';

export type EventLogServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

export function buildMediator(deps: Deps): EventLogServiceMediator {
  const useCases = runtimeUseCases(deps);
  return new Mediator({ useCases, middleware: [...] });
}

export interface EventLogServiceDIContainer extends Deps {
  database: Kysely<EventLogDatabase>;
  mediator: EventLogServiceMediator;
}

export async function createEventLogServiceContainer(
  logger: BaseLogger,
  config: ServiceConfig,
): Promise<EventLogServiceDIContainer> {
  // All DI setup here
  const deps: Deps = { /* all dependencies */ };
  const mediator = buildMediator(deps);
  return { ...deps, database: db, mediator };
}
```

## 📋 Implementation Order

1. **Setup** (Phase 1)
   - Create `features/` directory
   - Extract shared services (PII handler)

2. **Authorization** (Phase 2)
   - Move authorization logic to private static methods
   - Delete authorization client

3. **Features** (Phase 3) - Do ONE at a time:
   - Event Types (simplest)
   - Events
   - Retention Policies
   - PII Management

4. **Integration** (Phase 4-5)
   - Create service-level aggregator
   - Consolidate bootstrap
   - Delete `di.ts`

5. **Update Entry** (Phase 6)
   - Update `main.ts`

6. **Cleanup** (Phase 7)
   - Delete old files

7. **Test** (Phase 8)
   - Run all tests
   - Verify functionality

8. **Document** (Phase 9)
   - Update README

## ✅ Testing Commands

```bash
# Run tests
pnpm test

# Run specific service tests
pnpm --filter @intterra/event-log-svc test

# Type check
pnpm type-check

# Lint
pnpm lint

# Build
pnpm build:event-log-svc
```

## 🔗 Reference Files

**Study these files from `attachment-svc`:**
- `features/attachments/create-attachment/create-attachment.use-case.ts`
- `features/attachments/create-attachment/create-attachment.route.ts`
- `features/attachments/use-cases.ts`
- `features/use-cases.ts`
- `bootstrap.ts`

## ⚠️ Critical Reminders

- ✅ Maintain all business logic - no functionality loss
- ✅ Preserve all authorization checks
- ✅ Keep tenant isolation
- ✅ Co-locate tests with implementation
- ✅ Use named exports only
- ✅ Work one feature at a time
- ✅ Test after each feature migration
- ❌ No `any` types
- ❌ No default exports
- ❌ Don't skip tests

---

**Full Details**: See `REFACTOR_TICKET.md`
