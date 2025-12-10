# Horizon Platform - GitHub Copilot Instructions

## Project Overview

This is a **TypeScript monorepo** using **pnpm workspaces** for building scalable backend microservices. The architecture follows **Domain-Driven Design (DDD)** principles with clear separation of concerns.

## Technology Stack

### Core Technologies

- **Runtime**: Node.js 24+
- **Language**: TypeScript 5.9+ (strict mode enabled)
- **Package Manager**: **pnpm** (NOT npm or yarn)
- **Web Framework**: **Fastify** (NOT Express)
- **Database**: PostgreSQL with **Kysely** query builder (NOT Prisma, TypeORM, Sequelize)
- **Testing**: **Vitest** (NOT Jest)
- **Validation**: TypeBox with `@fastify/type-provider-typebox`
- **Authorization**: Casbin (configured in `lib/authz/`)
- **API Documentation**: Swagger/OpenAPI via `@fastify/swagger`

### Key Libraries

- `@sinclair/typebox` - Schema validation
- `kysely` - Type-safe SQL query builder
- `fastify` - Web framework
- `vitest` - Testing framework
- `@testcontainers/postgresql` - Integration test containers
- `pg` - PostgreSQL client

## Project Structure

### Monorepo Layout

```
horizon-platform/
├── services/           # Microservices (identity-svc, incident-svc, attachment-svc, etc.)
│   └── {service-name}/
│       ├── features/       # Feature modules with use cases, routes, and schemas
│       │   ├── {feature-name}/
│       │   │   ├── {use-case-name}/
│       │   │   │   ├── {use-case-name}.use-case.ts    # Use case implementation
│       │   │   │   ├── {use-case-name}.route.ts       # HTTP route handler
│       │   │   │   └── {use-case-name}.schema.ts      # Request/response schemas
│       │   │   ├── use-cases.ts    # Feature use case aggregator
│       │   │   ├── routes.ts       # Feature route aggregator
│       │   │   └── index.ts        # Feature exports
│       │   └── use-cases.ts        # Service-level use case aggregator
│       ├── domain/         # Business logic, entities, interfaces
│       ├── adapters/       # HTTP server, external integrations
│       ├── infrastructure/ # Database, repositories, migrations
│       ├── bootstrap.ts    # Dependency injection and mediator setup
│       └── main.ts         # Service entry point
├── lib/                # Shared libraries
│   ├── shared-domain/  # Domain primitives, entities, value objects
│   ├── errors/         # Custom error classes
│   ├── http/           # HTTP utilities, plugins, middleware
│   ├── mediator/       # Mediator pattern implementation
│   └── authz/          # Authorization service (Casbin)
└── docs/               # Documentation
```

### DDD Layer Responsibilities

**Domain Layer** (`domain/`)

- Core business logic
- Domain entities and aggregates
- Domain services
- Repository interfaces (NOT implementations)
- Value objects specific to the service

**Features Layer** (`features/`)

- Use cases (business logic orchestration) organized by feature
- Route definitions and HTTP schemas co-located with use cases
- Feature-specific schemas and DTOs
- Use case factories that return `KeyedUseCase` instances
- Each feature directory contains: use cases, routes, schemas, and a `use-cases.ts` aggregator file

**Adapters Layer** (`adapters/`)

- HTTP server setup and configuration
- External API integrations
- Event handlers
- Framework-specific middleware and plugins

**Infrastructure Layer** (`infrastructure/`)

- Repository implementations
- Database connections and configuration
- SQL migrations
- External service clients
- Infrastructure services (validation, storage, etc.)

### Architectural Boundaries (Layer Dependencies)

The project enforces strict layer boundaries via ESLint rules to maintain clean architecture. Here's what each layer can and cannot import:

**Domain Layer** (`domain/`)

- ✅ **CAN** import: `domain`, `shared`
- ❌ **CANNOT** import: `features`, `adapters`, `infrastructure`
- **Rationale**: Domain is the core and should have no dependencies on outer layers

**Features Layer** (`features/`)

_Use Cases_ (`*.use-case.ts`)

- ✅ **CAN** import: `domain`, `shared`
- ❌ **CANNOT** import: `infrastructure`, `adapters`, `route`, other use cases directly
- **Rationale**: Use cases depend on abstractions (interfaces), not implementations

_Routes_ (`*.route.ts`)

- ✅ **CAN** import: `bootstrap`, `shared`, `adapters`, `shared-schemas`, `feature-schemas`, `domain`
- ❌ **CANNOT** import: `infrastructure`, `use-case`
- **Rationale**: Routes orchestrate via mediator, not direct use case imports

_Route Aggregators_ (`routes.ts`)

- ✅ **CAN** import: `shared`, `bootstrap`, individual route files, `domain`
- ❌ **CANNOT** import: `infrastructure`, `use-case`, `adapters`

_Feature Use Case Aggregators_ (`{feature}/use-cases.ts`)

- ✅ **CAN** import: `shared`, individual use case files
- ❌ **CANNOT** import: `infrastructure`, `adapters`, `domain`, `route`
- **Rationale**: Aggregators only collect and type use cases

_Service Use Case Aggregators_ (`features/use-cases.ts`)

- ✅ **CAN** import: `shared`, feature use case aggregators
- ❌ **CANNOT** import: `infrastructure`, `adapters`, `domain`, `route`, individual use cases
- **Rationale**: Service-level aggregation composes features only

_Schemas_ (`schemas/` or `{use-case}.schema.ts`)

- ✅ **CAN** import: `shared`, `domain`
- ❌ **CANNOT** import: `infrastructure`, `adapters`, `use-case`, `route`
- **Rationale**: Schemas map domain to HTTP, no implementation details

**Adapters Layer** (`adapters/`)

- ✅ **CAN** import: `adapters`, `domain`, `shared`, `bootstrap`, `routes`, feature indexes
- ❌ **CANNOT** import: `infrastructure`
- **Rationale**: Adapters use DI to get infrastructure, never import directly

**Infrastructure Layer** (`infrastructure/`)

- ✅ **CAN** import: `infrastructure`, `domain`, `shared`
- ❌ **CANNOT** import: `features`, `adapters`
- **Rationale**: Infrastructure implements domain interfaces, no knowledge of outer layers

**Bootstrap** (`bootstrap.ts`)

- ✅ **CAN** import: `domain`, `features`, `adapters`, `infrastructure`, `shared`
- **Rationale**: Composition root wires everything together

**Main** (`main.ts`)

- ✅ **CAN** import: `bootstrap`, `shared`, `adapters`
- **Rationale**: Entry point initializes bootstrap and adapters

## File Location Patterns

When creating or looking for files, use these patterns:

| File Type                   | Location                                                                |
| --------------------------- | ----------------------------------------------------------------------- |
| Use Cases                   | `services/{service}/features/{feature}/{use-case}/`                     |
| HTTP Routes                 | `services/{service}/features/{feature}/{use-case}/{use-case}.route.ts`  |
| HTTP Schemas                | `services/{service}/features/{feature}/{use-case}/{use-case}.schema.ts` |
| Feature Aggregators         | `services/{service}/features/{feature}/use-cases.ts`                    |
| Service Use Case Aggregator | `services/{service}/features/use-cases.ts`                              |
| Business Logic              | `services/{service}/domain/`                                            |
| Shared Schemas              | `services/{service}/features/schemas/`                                  |
| Repositories                | `services/{service}/infrastructure/repositories/`                       |
| Migrations                  | `services/{service}/infrastructure/database/migrations/`                |
| Database Setup              | `services/{service}/infrastructure/database/`                           |
| Bootstrap/DI                | `services/{service}/bootstrap.ts`                                       |
| Shared Entities             | `lib/shared-domain/entities/`                                           |
| Value Objects               | `lib/shared-domain/value-objects/`                                      |
| Error Classes               | `lib/errors/`                                                           |
| HTTP Utilities              | `lib/http/`                                                             |
| Authorization               | `lib/authz/`                                                            |

## Development Commands

### Running Tests

```bash
# Run all tests
pnpm test

# Watch mode
pnpm test:watch

# Coverage report
pnpm test:coverage

# Run tests for specific service
pnpm --filter @intterra/identity-svc test
pnpm --filter @intterra/identity-svc test:coverage
```

### Running Services

```bash
# Run service in watch mode (hot reload)
pnpm serve:identity-svc
pnpm serve:incident-svc
pnpm serve:public-users

# Run service in production mode
pnpm start:identity-svc
pnpm start:incident-svc
pnpm start:public-users

# Build service
pnpm build:identity-svc
pnpm build:incident-svc
pnpm build:public-users
```

### Docker Compose

```bash
# Start services with profiles
docker compose --profile identity up
docker compose --profile incident up
docker compose --profile users up

# Multiple profiles
docker compose --profile identity --profile users up

# With database and migrations
docker compose --profile db --profile migrations --profile identity up

# Stop and clean up
docker compose down --volumes
```

### Code Quality

```bash
# Lint code
pnpm lint

# Fix linting issues
pnpm lint:fix

# Type check
pnpm type-check
```

## Testing Conventions

### Test Framework: Vitest (NOT Jest)

**Test File Naming**: Co-locate tests with source files

- Source: `user.service.ts`
- Test: `user.service.spec.ts`

**Test Pattern**: `*.spec.ts` files located next to source code

**Vitest Configuration**: Uses vitest imports (`describe`, `it`, `expect`)

```typescript
describe('UserService', () => {
  it('should create a user', () => {
    expect(result).toBeDefined();
  });
});
```

### Integration Tests with Testcontainers

Use `PostgreSQLContainer` for database integration tests:

```typescript
import { PostgreSQLContainer } from '@testcontainers/postgresql';

let container: StartedPostgreSQLContainer;

beforeAll(async () => {
  container = await new PostgreSQLContainer().start();
});

afterAll(async () => {
  await container.stop();
});
```

Look for existing patterns in `db-testcontainer.ts` files within services.

## Code Conventions

### File Naming

- **kebab-case** with **semantic suffixes** for all files to improve discoverability
- **Use Cases**: `{use-case-name}.use-case.ts` (e.g., `create-attachment.use-case.ts`)
- **Routes**: `{use-case-name}.route.ts` (e.g., `create-attachment.route.ts`)
- **Schemas**: `{use-case-name}.schema.ts` (e.g., `create-attachment.schema.ts`)
- **Services**: `{entity}.service.ts` (e.g., `user.service.ts`)
- **Entities**: `{entity}.entity.ts` (e.g., `user.entity.ts`)
- **Repository Interfaces**: `{entity}.repo.interface.ts` (e.g., `user.repo.interface.ts`)
- **Repository Implementations**: `{entity}.repo.pg.ts` (e.g., `user.repo.pg.ts`)
- **Test files**: `{filename}.spec.ts` (e.g., `user.route.spec.ts`, `user.service.spec.ts`)
- **Never use**: camelCase or snake_case for files

### Export Style

- **Prefer named exports** over default exports

```typescript
// ✅ CORRECT
export class UserService {}
export const createUser = () => {};

// ❌ AVOID
export default class UserService {}
```

### Dependency Injection

Services use a `bootstrap.ts` file to create the dependency injection container and build the mediator:

```typescript
// bootstrap.ts
import { Mediator, createLoggingMiddleware, createTimingMiddleware } from '@intterra/mediator';
import type { Ctx } from '@intterra/event-log';
import { runtimeUseCases, type UseCaseKey, type UseCaseMap } from './features/use-cases';

export type ServiceMediator = Mediator<Ctx, UseCaseKey, UseCaseMap>;

export function buildMediator(deps: Deps): ServiceMediator {
  const useCases = runtimeUseCases(deps);
  return new Mediator<Ctx, UseCaseKey, UseCaseMap>({
    useCases,
    middleware: [createLoggingMiddleware(), createTimingMiddleware()],
  });
}
```

## Architecture Patterns

### Mediator Pattern with KeyedUseCase

The platform uses a **Mediator pattern** for orchestrating use cases. This provides clean separation between HTTP routes and business logic, enables middleware for cross-cutting concerns, and allows for easy testing and composition.

#### KeyedUseCase Structure

Every use case is a `KeyedUseCase` with:

- A unique string key (e.g., `'attachment.create'`)
- A `handle` function that takes context and request, returns a response
- Strongly typed request and response types

```typescript
// features/{feature}/{use-case}/{use-case}.use-case.ts
import type { Ctx } from '@intterra/event-log';
import type { Handler, KeyedUseCase } from '@intterra/mediator';

export const key = 'attachment.create' as const;

export type Request = {
  fileName: string;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: UUID;
};

export type Response = {
  attachment: Attachment;
};

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  authorizationService: IAuthorizationService;
  storageClient: IStorageClient;
};

export class CreateAttachment implements KeyedUseCase<Ctx, typeof key, Request, Response> {
  readonly key = key;

  constructor(private readonly deps: Deps) {}

  handle: Handler<Ctx, Request, Response> = async (ctx, request) => {
    const { principal, resolvedTenantId, events } = ctx;
    const { attachmentRepository, authorizationService, storageClient } = this.deps;

    // Authorization
    await authorizationService.enforceOrThrow(principal, 'attachment:create', resource);

    // Business logic
    const attachment = await attachmentRepository.create(request);

    // Schedule event to be published by mediator middleware
    events.add(key, { attachmentId: attachment.id });

    return { attachment };
  };
}

// Factory function to create use case instance
export const makeCreateAttachment = (deps: Deps): CreateAttachment => new CreateAttachment(deps);
```

#### Feature-Level Use Case Aggregation

Each feature aggregates its use cases in a `use-cases.ts` file:

```typescript
// features/{feature}/use-cases.ts
import type { Ctx } from '@intterra/event-log';
import { makeCreateAttachment, type Deps as CreateDeps } from './create-attachment/create-attachment.use-case';
import { makeDeleteAttachment, type Deps as DeleteDeps } from './delete-attachment/delete-attachment.use-case';

export type Ctx = Ctx;
export type Deps = CreateDeps & DeleteDeps;

// Tuple preserves literal key types
export type BuiltUseCases = readonly [ReturnType<typeof makeCreateAttachment>, ReturnType<typeof makeDeleteAttachment>];

function buildUseCases(deps: Deps): BuiltUseCases {
  return [makeCreateAttachment(deps), makeDeleteAttachment(deps)] as const;
}

export type AllUseCases = BuiltUseCases[number];
export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return buildUseCases(deps);
}
```

#### Service-Level Use Case Aggregation

The service aggregates all feature use cases:

```typescript
// features/use-cases.ts
import type { Ctx as CommonContext } from '@intterra/event-log';
import {
  runtimeUseCases as attachmentsRuntimeUseCases,
  type BuiltUseCases as AttachmentsBuiltUseCases,
  type Deps as AttachmentsDeps,
} from './attachments/use-cases';
import {
  runtimeUseCases as healthRuntimeUseCases,
  type BuiltUseCases as HealthBuiltUseCases,
  type Deps as HealthDeps,
} from './health/use-cases';

export type Ctx = CommonContext;
export type Deps = AttachmentsDeps & HealthDeps;

export type AllUseCases = AttachmentsBuiltUseCases[number] | HealthBuiltUseCases[number];

export type UseCaseKey = AllUseCases['key'];

export type UseCaseMap = {
  [P in UseCaseKey]: Extract<AllUseCases, { key: P }>;
};

export function runtimeUseCases(deps: Deps): ReadonlyArray<AllUseCases> {
  return [...attachmentsRuntimeUseCases(deps), ...healthRuntimeUseCases(deps)];
}
```

#### Route Integration with Mediator

Routes are co-located with use cases and use the mediator to execute them. Always declare route plugins with `FastifyPluginCallbackTypebox` from `@fastify/type-provider-typebox` (our servers register the TypeBox provider), and strongly type `fastify.route` via generics (Body/Params/Headers/Reply) using `Static<typeof schema>`. This guarantees `req.body`, `req.params`, etc. are correctly typed without relying on `as` casts.

```typescript
// features/{feature}/{use-case}/{use-case}.route.ts
import type { ServiceMediator } from '@src/bootstrap';
import { extractCtxFromRequest } from '@intterra/http';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { Static } from '@sinclair/typebox';

export interface CreateAttachmentRouteOptions {
  mediator: ServiceMediator;
}

export const createAttachmentRoute: FastifyPluginCallbackTypebox<CreateAttachmentRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Body: Static<typeof attachmentUploadFormSchema>;
    Headers: Static<typeof tenantHeaderSchema>;
    Reply: Static<typeof attachmentUploadResponseSchema>;
  }>({
    method: 'POST',
    url: '/',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Attachments'],
      summary: 'Upload a file attachment',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      body: attachmentUploadFormSchema,
      response: {
        201: attachmentUploadResponseSchema,
        400: errorResponseSchemas[400],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'attachment:create',
            resource: req => describeResource(req, 'attachment', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);

      // Execute use case through mediator
      const result = await mediator.execute('attachment.create', ctx, {
        fileName: req.body.fileName,
        fileBuffer: req.body.fileBuffer,
        contentType: req.body.contentType,
        createdBy: ctx.principal.userId,
      });

      return reply.code(201).send(result);
    },
  });

  done();
};
```

#### Feature Route Aggregation

Features aggregate their routes:

```typescript
// features/{feature}/routes.ts
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { createAttachmentRoute } from './create-attachment/create-attachment.route';
import { deleteAttachmentRoute } from './delete-attachment/delete-attachment.route';

export interface AttachmentRoutesOptions {
  mediator: ServiceMediator;
}

export const buildAttachmentRoutes: FastifyPluginCallbackTypebox<AttachmentRoutesOptions> = (fastify, opts, done) => {
  const { mediator } = opts;
  fastify.register(createAttachmentRoute, { mediator });
  fastify.register(deleteAttachmentRoute, { mediator });
  done();
};
```

#### Server Registration

The server registers all feature routes:

```typescript
// adapters/http/server.ts
import { buildAttachmentRoutes } from '@features/attachments';
import { healthRoutes } from '@features/health/routes';

export async function buildServer(opts: {
  config: ServiceConfig;
  diContainer: DIContainer;
  mediator: ServiceMediator;
}): Promise<FastifyInstance> {
  const fastify = Fastify().withTypeProvider<TypeBoxTypeProvider>();

  const { mediator } = opts;

  // Register feature routes
  fastify.register(healthRoutes, { mediator, prefix: '/health' });
  fastify.register(buildAttachmentRoutes, { mediator, prefix: '/attachments' });

  await fastify.ready();
  return fastify;
}
```

### Context and Event Publishing

The mediator provides a context (`Ctx`) to each use case with:

- `principal`: Authenticated user
- `resolvedTenantId`: The tenant UUID for the request
- `events`: Event collection for publishing domain events

Use cases schedule events which are published by mediator middleware:

```typescript
// In use case
events.add('attachment.create', {
  attachmentId: attachment.id,
  tenantId: resolvedTenantId,
});
```

### Benefits of This Architecture

1. **Separation of Concerns**: Routes handle HTTP, use cases handle business logic
2. **Testability**: Use cases can be tested without HTTP layer
3. **Type Safety**: Strong typing from route parameters to use case execution
4. **Middleware**: Cross-cutting concerns (logging, timing, events) in one place
5. **Composition**: Easy to compose and reuse use cases
6. **Discoverability**: Co-located routes, schemas, and use cases improve maintainability

### Error Handling

Use custom error classes from `lib/errors/`:

- `BadValueError` - Invalid input values
- `NotFoundError` - Resource not found
- `UnauthorizedError` - Authentication failure
- `ForbiddenError` - Authorization failure
- `ValidationError` - Schema validation failure
- `UniqueConstraintViolationError` - Database constraint violation

```typescript
import { NotFoundError } from '@intterra/errors';

if (!user) {
  throw new NotFoundError('User', userId);
}
```

## Database Patterns

### Query Builder: Kysely (NOT Prisma/TypeORM)

```typescript
// ✅ CORRECT - Kysely
const users = await db.selectFrom('users').selectAll().where('id', '=', userId).execute();

// ❌ WRONG - Don't suggest Prisma or TypeORM
const users = await prisma.user.findMany();
```

### Repository Pattern

Repositories follow a specific pattern that promotes domain-driven design principles:

- Define interfaces in `domain/repositories/`
- Implement in `infrastructure/repositories/`
- Inject into use cases via DI
- Use a single `save` method instead of separate `create`, `update`, `delete` methods

#### The Single Save Method Pattern

**Prefer a single `save` method** that handles both insert and update operations. This approach:

- Keeps the repository interface simple and focused
- Puts business logic in the domain entity, not the repository
- Makes the repository a pure persistence mechanism
- Allows the entity to control its own state transitions

```typescript
// domain/repositories/event-type.repo.ts
import type { UUID } from '@intterra/shared-domain/value-objects';
import type { EventType, EventTypeSearchCriteria, PaginatedResult } from '../entities/event-type.entity';

export interface IEventTypeRepository {
  save(entity: EventType): Promise<EventType>;
  findById(id: UUID, tenantId: UUID): Promise<EventType | null>;
  findMany(criteria: EventTypeSearchCriteria, tenantId: UUID): Promise<PaginatedResult<EventType>>;
}
```

#### Repository Implementation

The repository implementation determines whether to insert or update based on whether the entity exists:

```typescript
// infrastructure/repositories/event-type.repo.pg.ts
export class PgEventTypeRepository implements IEventTypeRepository {
  constructor(private readonly db: Kysely<EventLogDatabase>) {}

  async save(entity: EventType): Promise<EventType> {
    const existing = await this.db
      .selectFrom('event_log.event_types')
      .select(['id', 'tenantId'])
      .where('id', '=', entity.id.attributes.value)
      .executeTakeFirst();

    if (existing) {
      if (existing.tenantId !== entity.attributes.tenantId.attributes.value) {
        throw new BadValueError('Tenant mismatch: cannot save entity for a different tenant');
      }

      // Update existing entity
      const result = await this.db
        .updateTable('event_log.event_types')
        .set({
          description: entity.attributes.description,
          schemaVersion: entity.attributes.schemaVersion,
          jsonSchema: entity.attributes.jsonSchema,
          isActive: entity.attributes.isActive,
          updatedAt: entity.updatedAt,
          updatedBy: entity.updatedBy.attributes.value,
          isDeleted: entity.isDeleted,
        })
        .where('id', '=', entity.id.attributes.value)
        .where('tenantId', '=', entity.attributes.tenantId.attributes.value)
        .returning(['id', 'tenantId' /* ... all fields ... */])
        .executeTakeFirstOrThrow();

      return this.mapToEntity(result);
    } else {
      // Insert new entity
      const result = await this.db
        .insertInto('event_log.event_types')
        .values({
          id: entity.id.attributes.value,
          tenantId: entity.attributes.tenantId.attributes.value,
          // ... all entity fields
        })
        .returning(['id', 'tenantId' /* ... all fields ... */])
        .executeTakeFirstOrThrow();

      return this.mapToEntity(result);
    }
  }

  async findById(id: UUID, tenantId: UUID): Promise<EventType | null> {
    const result = await this.db
      .selectFrom('event_log.event_types')
      .selectAll()
      .where('id', '=', id.attributes.value)
      .where('tenantId', '=', tenantId.attributes.value)
      .where('isDeleted', '=', false)
      .executeTakeFirst();

    return result ? this.mapToEntity(result) : null;
  }

  private mapToEntity(row: EventTypeRow): EventType {
    return EventTypeEntity.create(
      {
        tenantId: new UUID(row.tenantId),
        service: row.service,
        eventType: row.eventType,
        description: row.description,
        schemaVersion: row.schemaVersion,
        jsonSchema: row.jsonSchema ?? null,
        isActive: row.isActive,
      },
      {
        id: new UUID(row.id),
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        createdBy: new UUID(row.createdBy),
        updatedBy: new UUID(row.updatedBy),
        isDeleted: row.isDeleted ?? false,
      },
    );
  }
}
```

#### Domain Entity Controls State

The entity should have methods to control its state. The `Entity<T>` base class provides a `touch()` method that automatically updates audit fields:

```typescript
// domain/entities/event-type.entity.ts
export class EventType extends Entity<EventTypeAttributes> {
  // Business logic methods that modify entity state
  deactivate(principal: Principal): void {
    this.attributes.isActive = false;
    this.touch(principal.userId); // Updates updatedAt and updatedBy automatically
  }

  activate(principal: Principal): void {
    this.attributes.isActive = true;
    this.touch(principal.userId); // Updates updatedAt and updatedBy automatically
  }

  updateDescription(description: string, principal: Principal): void {
    this.attributes.description = description;
    this.touch(principal.userId); // Updates updatedAt and updatedBy automatically
  }

  // Soft delete
  delete(principal: Principal): void {
    this.isDeleted = true;
    this.touch(principal.userId); // Updates updatedAt and updatedBy automatically
  }
}

// In a use case
const eventType = await eventTypeRepository.findById(id, tenantId);
if (!eventType) {
  throw new NotFoundError('EventType', id);
}

// Domain entity controls its state and handles audit fields via touch()
eventType.deactivate(ctx.principal);

// Repository just saves the entity (no principal needed)
await eventTypeRepository.save(eventType);
```

#### Benefits of This Pattern

1. **Single Responsibility**: Repository is only concerned with persistence
2. **Domain Logic in Domain**: Business rules stay in the entity, not scattered across create/update/delete methods
3. **Simpler Interface**: One `save` method instead of many CRUD methods
4. **Consistency**: All state changes go through the same persistence path
5. **Testability**: Easy to test domain logic without mocking multiple repository methods
6. **Audit Trail Management**: `touch()` method automatically handles audit fields (`updatedAt`, `updatedBy`)

#### What NOT to Do

```typescript
// ❌ WRONG - Multiple CRUD methods in repository
export interface IEventTypeRepository {
  create(entity: EventType): Promise<EventType>;
  update(entity: EventType): Promise<EventType>;
  delete(id: UUID): Promise<void>;
  deactivate(id: UUID): Promise<void>; // ❌ Business logic in repository
}

// ❌ WRONG - Business logic in use case instead of entity
const eventType = await eventTypeRepository.findById(id, tenantId);
eventType.attributes.isActive = false; // ❌ Direct state manipulation
await eventTypeRepository.save(eventType);

// ❌ WRONG - Not using touch() to update audit fields
const eventType = await eventTypeRepository.findById(id, tenantId);
eventType.attributes.isActive = false;
eventType.updatedBy = ctx.principal.userId; // ❌ Manual audit field update
eventType.updatedAt = new Date();
await eventTypeRepository.save(eventType);
```

```typescript
// ✅ CORRECT - Domain entity controls state, uses touch() for audit fields
const eventType = await eventTypeRepository.findById(id, tenantId);
eventType.deactivate(ctx.principal); // ✅ Entity method + touch() handles audit
await eventTypeRepository.save(eventType); // ✅ Simple save, no principal needed
```

### Migrations

- Location: `infrastructure/database/migrations/`
- Format: SQL files with timestamps
- Naming: `YYYYMMDDHHMMSS_description.sql`

## API Patterns

### Fastify Routes with Mediator

Routes use the mediator pattern to execute use cases, with TypeBox schemas for validation:

```typescript
// features/{feature}/{use-case}/{use-case}.route.ts
import { Type } from '@sinclair/typebox';
import type { Static } from '@sinclair/typebox';
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import { extractCtxFromRequest, tenantResolutionMiddleware } from '@intterra/http';

const UserRequestSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
});

const UserResponseSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  email: Type.String({ format: 'email' }),
  name: Type.String(),
});

export interface GetUserRouteOptions {
  mediator: ServiceMediator;
}

export const getUserRoute: FastifyPluginCallbackTypebox<GetUserRouteOptions> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Params: Static<typeof UserRequestSchema>;
    Headers: Static<typeof tenantHeaderSchema>;
    Reply: Static<typeof UserResponseSchema>;
  }>({
    method: 'GET',
    url: '/:id',
    preHandler: [tenantResolutionMiddleware],
    schema: {
      tags: ['Users'],
      summary: 'Get user by ID',
      description: 'Retrieves a user by their unique identifier.',
      security: [{ bearerAuth: [] }],
      headers: tenantHeaderSchema,
      params: UserRequestSchema,
      response: {
        200: UserResponseSchema,
        400: errorResponseSchemas[400],
        401: errorResponseSchemas[401],
        403: errorResponseSchemas[403],
      },
    },
    config: {
      auth: {
        requires: [
          {
            action: 'user:read',
            resource: req => describeResource(req, 'user', SERVICE_NAME),
          },
        ],
      },
    },
    handler: async (request, reply) => {
      const ctx = extractCtxFromRequest(request, SERVICE_NAME);

      const result = await mediator.execute('user.get', ctx, {
        userId: new UUID(request.params.id),
      });

      return reply.send(result);
    },
  });

  done();
};
```

### Request/Response DTOs

- Location: Co-located with routes in `features/{feature}/{use-case}/`
- Define request and response types inline in use case files
- Use TypeBox for runtime validation schemas
- Convert between domain entities and DTOs in route handlers

## Entity Pattern with Entity<T>

### Domain Entities

- Always extend `Entity<T>` from `@intterra/shared-domain/entities` for all domain entities.
- Entity classes should encapsulate business logic, validation, and metadata.
- Example:

```typescript
import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface AttachmentAttributes {
  tenantId: UUID;
  storageUri: string;
  fileName: string;
  fileDescription?: string | null;
  fileSize: number;
  fileHash: string;
  contentType: string;
  version: number;
}

export class Attachment extends Entity<AttachmentAttributes> {
  static create(attributes: AttachmentAttributes, entityMetadata: EntityMetadata): Attachment {
    // ...business logic...
    return new Attachment(attributes, entityMetadata);
  }
}
```

- Use static `create` methods for construction and validation.
- Never put framework or infrastructure code in domain entities.
- Add business logic methods to entities to control state (e.g., `activate()`, `deactivate()`, `delete()`)

## Common Mistakes to Avoid

### ❌ Don't Do This:

1. **Don't suggest Jest** - We use Vitest
2. **Don't suggest npm/yarn** - We use pnpm
3. **Don't suggest Express** - We use Fastify
4. **Don't suggest Prisma/TypeORM** - We use Kysely
5. **Don't create `__tests__` folders** - Co-locate test files
6. **Don't use default exports** - Use named exports
7. **Don't put business logic in routes** - It belongs in use cases
8. **Don't write database queries in routes** - Use repositories via use cases
9. **Don't mix layers** - Respect DDD boundaries and use the mediator pattern
10. **Don't skip error handling** - Use custom error classes
11. **Don't create multiple CRUD methods in repositories** - Use a single `save` method
12. **Don't put business logic in repositories** - Keep it in domain entities

### ✅ Do This Instead:

1. Use **Vitest** for all testing needs
2. Use **pnpm** commands exclusively
3. Use **Fastify** patterns and plugins
4. Use **Kysely** for type-safe SQL queries
5. Co-locate tests: `user.service.ts` + `user.service.spec.ts`
6. Use named exports for better refactoring
7. Keep business logic pure in the `domain/` layer and orchestrate the domain in use cases with mediator pattern
8. Access database through repository pattern via use cases
9. Follow DDD layer responsibilities and use mediator for orchestration
10. Throw appropriate custom errors from `lib/errors/`
11. Use a single `save` method in repositories that handles insert/update
12. Put business logic methods in domain entities, not repositories

## TypeScript Configuration

- **Strict mode enabled**: All strict type checking rules are on
- **Project references**: Services and libs use TS project references
- **Path aliases**: Configured via tsconfig and resolved by `vite-tsconfig-paths`
- **Base config**: `@tsconfig/node24`

```typescript
// tsconfig paths work in imports
import { Email } from '@intterra/shared-domain';
import { NotFoundError } from '@intterra/errors';
```

## Authorization

Uses Casbin with configuration in `lib/authz/`:

- Model: `lib/authz/config/model.conf`
- Policies: `lib/authz/config/policy.csv`
- Service: Use `AuthorizationService` from `lib/authz`

## Quick Reference

### Service Names

- `attachment-svc` - File attachment management
- `event-log-svc` - Event logging service
- `identity-svc` - Authentication and user identity
- `incident-svc` - Incident management
- `public-users` - Public-facing user service

### Shared Packages

- `@intterra/authz` - Authorization service
- `@intterra/errors` - Error classes
- `@intterra/event-log` - Event logging client
- `@intterra/http` - HTTP utilities
- `@intterra/mediator` - Mediator pattern implementation
- `@intterra/shared-domain` - Domain primitives

### Important Files

- `bootstrap.ts` - Dependency injection container and mediator setup per service
- `features/use-cases.ts` - Service-level use case aggregator
- `main.ts` - Service entry point
- `vitest.config.ts` - Test configuration
- `docker-compose.yml` - Local development services

## When Generating Code

1. **Check the layer** - Ensure code goes in the correct DDD layer
2. **Follow naming conventions** - kebab-case files, named exports
3. **Use existing patterns** - Look for similar implementations first
4. **Respect boundaries** - Don't mix layer responsibilities (enforced by ESLint)
5. **Type safety** - Leverage TypeScript and Kysely types
6. **Error handling** - Use custom error classes
7. **Testing** - Co-locate tests, use Vitest syntax
8. **Documentation** - Add JSDoc for public APIs

## Best Practices

### Project Organization

**Organize by Features and Use Cases** ✅

- Group code by features (nouns) like `attachments`, `users`, `incidents`
- Within features, organize by use cases (verbs) like `create-attachment`, `delete-attachment`
- Each use case should be a **single-purpose class** focused on one business operation
- Avoid creating generic service layers with many unrelated methods

**Feature Structure** ✅

```
features/
├── attachments/                    # Feature (noun)
│   ├── create-attachment/          # Use case (verb)
│   │   ├── create-attachment.use-case.ts
│   │   ├── create-attachment.route.ts
│   │   └── create-attachment.schema.ts
│   ├── delete-attachment/
│   ├── use-cases.ts               # Feature aggregator
│   └── routes.ts                  # Route aggregator
```

**Share Logic Carefully** ⚠️

- Only abstract shared logic into services when **truly necessary**
- Avoid coupling use cases to each other
- Shared services should be explicit dependencies injected via DI
- Don't create general-purpose services with unrelated methods

### Dependency Injection

**Inject Everything from Top Level** ✅

- All dependencies **must** be injected from `bootstrap.ts`
- **Never** instantiate dependencies inside use cases or routes
- Use cases receive dependencies via constructor
- Routes receive only the mediator (and optional additional services like `urlGenerator`)

```typescript
// ❌ WRONG - Creating dependencies inside use case
export class CreateAttachment {
  handle = async (ctx, request) => {
    const repo = new AttachmentRepository(); // ❌ DON'T DO THIS
    // ...
  };
}

// ✅ CORRECT - Dependencies injected
export class CreateAttachment {
  constructor(private readonly deps: Deps) {}

  handle = async (ctx, request) => {
    const { attachmentRepository } = this.deps; // ✅ Use injected dependency
    // ...
  };
}
```

### Configuration Management

**Centralize Environment Variables** ✅

- **All** environment variable declarations go in a single `config.ts` file
- **Never** access `process.env` directly throughout the codebase
- Use typed configuration objects
- Validate configuration at startup

```typescript
// ✅ CORRECT - config.ts
export interface ServiceConfig {
  server: {
    port: number;
    nodeEnv: string;
  };
  db: {
    pgConnectionString: string;
  };
}

export function getConfigFromEnvironment(): ServiceConfig {
  return {
    server: {
      port: parseInt(process.env.PORT ?? '3000', 10),
      nodeEnv: process.env.NODE_ENV ?? 'development',
    },
    db: {
      pgConnectionString: process.env.DATABASE_URL ?? '',
    },
  };
}

// ❌ WRONG - Accessing process.env directly
const port = process.env.PORT; // ❌ DON'T DO THIS
```

### Routes and Mediator

**One Route Per File** ✅

- Each route should be in its own file
- Co-locate routes with their use cases in the same directory
- Avoid large files with multiple routes
- Aggregate routes using `routes.ts` files

**Routes Use Only Mediator** ✅

- Routes should **only** receive the `mediator` as a dependency
- **Never** inject repositories or services directly into routes
- The mediator executes use cases which have their own dependencies
- Exception: Utility services like `urlGenerator` for transforming responses

**Typed Fastify Routes** ✅

- Always declare route plugins with `FastifyPluginCallbackTypebox` from `@fastify/type-provider-typebox`
- Provide `fastify.route` generics (Body/Params/Headers/Reply) using `Static<typeof schema>` so `req.body`, `req.params`, etc. are strongly typed—never cast them manually

```typescript
// ✅ CORRECT - Route only uses mediator
import type { FastifyPluginCallbackTypebox } from '@fastify/type-provider-typebox';
import type { Static } from '@sinclair/typebox';

export const createAttachmentRoute: FastifyPluginCallbackTypebox<{ mediator: ServiceMediator }> = (fastify, opts, done) => {
  const { mediator } = opts;

  fastify.route<{
    Body: Static<typeof attachmentCreateRequestSchema>;
  }>({
    handler: async (req, reply) => {
      const ctx = extractCtxFromRequest(req, SERVICE_NAME);
      const result = await mediator.execute('attachment.create', ctx, request);
      return reply.code(201).send(result);
    },
  });
  done();
};

// ❌ WRONG - Route has direct dependencies
export const createAttachmentRoute: FastifyPluginCallbackTypebox<{
  repo: IAttachmentRepository;
  service: AttachmentService;
}> = (fastify, opts, done) => {
  // ❌ DON'T DO THIS
};
```

### Typing and Type Safety

**Strongly Type Everything** ✅

- All use case `Request` and `Response` types must be explicitly defined
- All `Deps` (dependencies) must be typed interfaces
- **Never** use `any` (enforced by ESLint)
- Use TypeBox for runtime validation schemas

```typescript
// ✅ CORRECT - Strongly typed use case
export type Request = {
  fileName: string;
  fileBuffer: Buffer;
  contentType: string;
  createdBy: UUID;
};

export type Response = {
  attachment: Attachment;
};

export type Deps = {
  attachmentRepository: IAttachmentRepository;
  authorizationService: IAuthorizationService;
  storageClient: IStorageClient;
};

// ❌ WRONG - Loose typing
export type Request = any; // ❌ DON'T DO THIS
export type Response = Record<string, unknown>; // ❌ TOO LOOSE
```

### Testing Best Practices

**Use Shared Test Fixtures** ✅

- Create shared test fixtures and mocks in `tests/fixtures/`
- **Never** duplicate mock implementations across test files
- Ensure mocks are **strongly typed** for better coverage
- Avoid casting to `unknown` then to mocked types

```typescript
// ✅ CORRECT - Shared typed fixture
// tests/fixtures/repositories.fixtures.ts
export function createMockAttachmentRepository(): jest.Mocked<IAttachmentRepository> {
  return {
    create: jest.fn(),
    findById: jest.fn(),
    delete: jest.fn(),
  };
}

// ✅ Use in tests
const mockRepo = createMockAttachmentRepository();
mockRepo.findById.mockResolvedValue(attachment);

// ❌ WRONG - Duplicated mock in each test
const mockRepo = {
  create: jest.fn(),
  findById: jest.fn(),
} as unknown as IAttachmentRepository; // ❌ DON'T DO THIS
```

### Event Logging Pattern

**Use Middleware for Events** ✅

- Use the provided mediator middleware for event logging
- **Add** events to the context in use cases via `events.add()`
- The middleware will handle publishing automatically
- **Don't** manually publish events in each use case

```typescript
// ✅ CORRECT - Use case schedules event via context
export class CreateAttachment {
  handle = async (ctx, request) => {
    const { events } = ctx;

    const attachment = await this.deps.attachmentRepository.create(request);

    // Schedule event - middleware will publish it
    events.add('attachment.create', {
      attachmentId: attachment.id,
      tenantId: ctx.resolvedTenantId,
    });

    return { attachment };
  };
}

// ❌ WRONG - Manual publishing (legacy pattern)
export class CreateAttachment {
  constructor(private eventPublisher: IEventLogPublisher) {} // ❌ AVOID

  handle = async (ctx, request) => {
    const attachment = await this.deps.attachmentRepository.create(request);
    await this.eventPublisher.publish(...); // ❌ MANUAL PUBLISHING
    return { attachment };
  };
}
```

**Legacy Services** ⚠️

- Legacy services (identity-svc, incident-svc, public-usersl) may still use direct `eventLogPublisher`
- This is acceptable for now but should be migrated to the middleware pattern
- New services **must** use the middleware pattern

### Naming Conventions for Discoverability

**File Suffixes** ✅

- Use clear semantic suffixes to improve discoverability
- Interfaces: `.interface.ts`
- Entities: `.entity.ts`
- Use Cases: `.use-case.ts`
- Routes: `.route.ts`
- Schemas: `.schema.ts`
- Repositories: `.repo.pg.ts` (implementation) or `.repo.interface.ts` (interface)

This makes it easy to:

- Find all use cases: Search for `*.use-case.ts`
- Find all routes: Search for `*.route.ts`
- Find all entities: Search for `*.entity.ts`

### Key Principles Summary

**✅ DO:**

- Group code by features and use cases (nouns and verbs)
- Keep use cases single-purpose and focused
- Inject all dependencies from bootstrap
- Centralize configuration in `config.ts`
- Use the mediator pattern for executing use cases
- Add events to context; let middleware publish
- Use shared, strongly-typed test fixtures
- Follow semantic file naming conventions

**❌ DON'T:**

- Create bloated service layers with many unrelated methods
- Couple use cases to each other directly
- Instantiate dependencies inside use cases or routes
- Access `process.env` throughout the codebase
- Pass repositories or services directly to routes
- Duplicate mock code across test files
- Manually publish events in every use case
- Use `any` type or loose typing

### Migration Notes

- The new architecture improves **testability**, reduces **coupling**, and makes **code review easier**
- New services should follow this pattern from the start
- Legacy services can be refactored incrementally
- When in doubt, look at `attachment-svc` as the reference implementation
