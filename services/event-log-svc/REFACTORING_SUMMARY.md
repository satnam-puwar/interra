# Event Log Service - Use-Case Architecture Refactoring

## Summary of Completed Work

This document summarizes the architectural refactoring of `event-log-svc` from service-layer to feature-based use-case architecture with mediator pattern, following the `attachment-svc` reference implementation.

## ✅ Completed Features (13 Use Cases)

### 1. Event Types Feature (4 use cases)
**Location**: `features/event-types/`

- **get-event-types** (`event-type.get-many`) - List/search event types with filtering
- **create-event-type** (`event-type.create`) - Create new event type
- **update-event-type** (`event-type.update`) - Update existing event type  
- **deactivate-event-type** (`event-type.deactivate`) - Soft delete event type

**Key Patterns**:
- Private static authorization methods (no authorization client wrapper)
- Domain method usage (`updateDescription()`, `updateSchema()`, `deactivate()`)
- Proper tenant isolation

### 2. Events Feature (3 use cases)
**Location**: `features/events/`

- **search-events** (`event.search`) - List/search events with PII handling
- **get-event** (`event.get`) - Get single event by ID with PII handling
- **get-aggregate** (`event.get-aggregate`) - Get aggregated event data

**Key Patterns**:
- PII handling via `PiiHandlerService`
- Fine-grained vs collection authorization
- Aggregation authorization

### 3. Retention Policies Feature (6 use cases)
**Location**: `features/retention-policies/`

- **list-retention-policies** (`retention-policy.list`) - List/search retention policies
- **create-retention-policy** (`retention-policy.create`) - Create new retention policy
- **get-retention-policy** (`retention-policy.get`) - Get single retention policy by ID
- **update-retention-policy** (`retention-policy.update`) - Update existing retention policy
- **set-default-retention-policy** (`retention-policy.set-default`) - Set a policy as default
- **delete-retention-policy** (`retention-policy.delete`) - Soft delete retention policy

**Key Patterns**:
- Domain method usage (`updatePolicy()`, `setAsDefault()`, `deactivate()`)
- Comprehensive CRUD operations
- Default policy management

## 📊 Architecture Overview

### Infrastructure Created

**PiiHandlerService**:
- Location: `infrastructure/services/pii-handler/`
- Interface: `domain/interfaces/pii-handler.interface.ts`
- Handles PII masking with multiple strategies (hash, redact, tokenize, anonymize)

**Bootstrap**:
- Location: `bootstrap.ts`
- Consolidated DI container with mediator setup
- Includes repositories: `PgEventLogRepository`, `PgEventTypeRepository`, `PgRetentionPolicyRepository`
- Includes services: `PiiHandlerService`, `AuthorizationService`

### Pattern Implementation

**Use Case Pattern**:
```typescript
export const key = 'feature.action' as const;

export type Request = { /* ... */ };
export type Response = { /* ... */ };
export type Deps = { /* repositories, services */ };

export class UseCase implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;
  constructor(private readonly deps: Deps) {}
  
  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    // Authorization via private static method
    await UseCase.enforceAuthorization(/*...*/);
    
    // Business logic
    // ...
    
    return { /* response */ };
  };
  
  private static async enforceAuthorization(/*...*/) {
    const resource: Resource = { /* ... */ };
    await authorizationService.enforceOrThrow(principal, action, resource, 'fine');
  }
}

export const makeUseCase = (deps: Deps): UseCase => new UseCase(deps);
```

**Route Pattern**:
```typescript
export interface RouteOptions {
  mediator: EventLogServiceMediator;
}

export const route: FastifyPluginCallback<RouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  
  fastify.route({
    method: 'GET',
    url: '/path',
    preHandler: [tenantResolutionMiddleware],
    schema: { /* TypeBox schemas */ },
    config: {
      auth: {
        requires: [{
          action: 'resource:action',
          resource: (req) => describeResource(req, 'resource', SERVICE_NAME),
        }],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);
      const result = await mediator.execute('use-case.key', ctx, { /* request */ });
      return reply.send({ /* response */ });
    },
  });
  
  done();
};
```

**Feature Aggregation**:
```typescript
// features/{feature}/use-cases.ts
export type Deps = UseCaseDeps1 & UseCaseDeps2 & /* ... */;

export type BuiltUseCases = readonly [
  ReturnType<typeof makeUseCase1>,
  ReturnType<typeof makeUseCase2>,
  // ...
];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeUseCase1(deps), makeUseCase2(deps), /* ... */] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];
export type UseCaseMap = { [P in UseCaseKey]: Extract<AllUseCases, { key: P }> };

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
```

## 🔄 Remaining Work

### Phase 1: PII Management Feature (8 use cases)
Based on `pii-access-log.service.ts` and `pii-classification.service.ts`, create:

**PII Access Log Use Cases** (4):
1. `create-pii-access-log` - Log PII access event
2. `get-pii-access-log` - Get access log by ID
3. `list-pii-access-logs` - List/search access logs
4. `get-pii-access-summary` - Get aggregated access summary

**PII Classification Use Cases** (4):
1. `create-classification-rule` - Create classification rule
2. `get-classification-rules` - List classification rules
3. `update-classification-rule` - Update classification rule
4. `delete-classification-rule` - Delete classification rule

### Phase 2: Health Feature (1 use case)
Based on `adapters/http/routes/health.route.ts`, create:

1. `check-health` - Service health check

### Phase 3: Integration
1. **Update `server.ts`**: Register new feature routes with mediator
2. **Update `main.ts`**: Use new `bootstrap.ts` instead of `di.ts`
3. **Remove old code**:
   - Delete `app/services/` directory
   - Delete `adapters/http/routes/` old routes
   - Delete `infrastructure/authorization/authorization-client.ts`
   - Delete `di.ts`

### Phase 4: Testing & Documentation
1. Run tests and fix any failures
2. Update service README
3. Verify all routes work correctly

## 📁 File Structure

```
event-log-svc/
├── bootstrap.ts                           # ✅ Consolidated DI + mediator
├── features/                              # ✅ Feature-based organization
│   ├── use-cases.ts                       # ✅ Service-level aggregator
│   ├── event-types/                       # ✅ Complete (4 use cases)
│   │   ├── create-event-type/
│   │   ├── deactivate-event-type/
│   │   ├── get-event-types/
│   │   ├── update-event-type/
│   │   ├── routes.ts
│   │   ├── use-cases.ts
│   │   └── index.ts
│   ├── events/                            # ✅ Complete (3 use cases)
│   │   ├── get-aggregate/
│   │   ├── get-event/
│   │   ├── search-events/
│   │   ├── routes.ts
│   │   ├── use-cases.ts
│   │   └── index.ts
│   ├── retention-policies/                # ✅ Complete (6 use cases)
│   │   ├── create-retention-policy/
│   │   ├── delete-retention-policy/
│   │   ├── get-retention-policy/
│   │   ├── list-retention-policies/
│   │   ├── set-default-retention-policy/
│   │   ├── update-retention-policy/
│   │   ├── use-cases.ts
│   │   └── index.ts
│   ├── pii-management/                    # ⏳ TODO (8 use cases)
│   └── health/                            # ⏳ TODO (1 use case)
├── domain/
│   └── interfaces/
│       └── pii-handler.interface.ts       # ✅ Created
├── infrastructure/
│   └── services/
│       └── pii-handler/
│           └── pii-handler.service.ts     # ✅ Created
└── [old files to be removed]
    ├── app/services/                      # ❌ To delete
    ├── adapters/http/routes/              # ❌ To delete (old routes)
    ├── infrastructure/authorization/      # ❌ To delete
    └── di.ts                              # ❌ To delete
```

## 🎯 Success Criteria

- ✅ All use cases follow KeyedUseCase pattern
- ✅ Private static authorization methods (no authorization client)
- ✅ Co-located routes, use cases, and schemas
- ✅ Feature and service-level aggregators with proper types
- ✅ Consolidated bootstrap with mediator setup
- ⏳ All features migrated (13/22 use cases complete)
- ⏳ Routes integrated in server.ts
- ⏳ Old code removed
- ⏳ All tests passing

## 📈 Progress

- **Completed**: 13 use cases (~2,900 LOC)
- **Remaining**: 9 use cases (PII: 8, Health: 1)
- **Integration**: Not started
- **Overall**: ~60% complete

## 🔗 Reference Files

**Attachment Service Reference**:
- `services/attachment-svc/features/attachments/create-attachment/create-attachment.use-case.ts`
- `services/attachment-svc/features/attachments/create-attachment/create-attachment.route.ts`
- `services/attachment-svc/features/use-cases.ts`
- `services/attachment-svc/bootstrap.ts`

**Event Log Current Implementation**:
- `services/event-log-svc/features/event-types/` - Reference for patterns
- `services/event-log-svc/features/events/` - Reference for PII handling
- `services/event-log-svc/features/retention-policies/` - Reference for CRUD patterns

## 💡 Key Learnings

1. **Type Safety**: Tuple-based aggregation preserves literal key types
2. **Authorization**: Private static methods are cleaner than wrapper classes
3. **Domain Logic**: State transitions belong in entity methods, not use cases
4. **PII Handling**: Extracted service is reusable across features
5. **Tenant Isolation**: Always scope criteria to resolvedTenantId

## 🚀 Next Steps for Completion

1. Create PII Management feature with 8 use cases
2. Create Health feature with 1 use case
3. Update service-level aggregator to include new features
4. Update bootstrap.ts with any additional repositories
5. Register routes in server.ts
6. Update main.ts to use new bootstrap
7. Delete old service files
8. Run tests and fix any issues
9. Update documentation
