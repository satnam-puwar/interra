# Horizon Platform - GitHub Copilot Instructions

## Project Overview

This is a **TypeScript monorepo** using **pnpm workspaces** for building scalable backend microservices. The architecture follows **Domain-Driven Design (DDD)** principles with clear separation of concerns.

## Technology Stack

### Core Technologies

- **Runtime**: Node.js 22+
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
├── services/           # Microservices (identity-svc, incident-svc, public-users)
│   └── {service-name}/
│       ├── domain/         # Business logic, entities, interfaces
│       ├── app/            # Application layer, service DTOs, use cases
│       ├── adapters/       # HTTP controllers, external integrations
│       ├── infrastructure/ # Database, repositories, migrations
│       ├── di.ts           # Dependency injection container
│       └── main.ts         # Service entry point
├── lib/                # Shared libraries
│   ├── shared-domain/  # Domain primitives, entities, value objects
│   ├── errors/         # Custom error classes
│   ├── http/           # HTTP utilities, plugins, middleware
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

**Application Layer** (`app/`)

- Use cases / application services
- Service-level DTOs (Data Transfer Objects) for use cases (adapter-specific request/response schemas remain with the adapters)
- Application-level orchestration
- Transaction boundaries

**Adapters Layer** (`adapters/`)

- HTTP controllers, routes, and schema definitions
- External API integrations
- Event handlers
- Own transport-specific schemas/DTOs for inbound adapters
- Presentation logic ONLY (no business logic)

**Infrastructure Layer** (`infrastructure/`)

- Repository implementations
- Database connections and configuration
- SQL migrations
- External service clients
- Framework-specific code

## File Location Patterns

When creating or looking for files, use these patterns:

| File Type                            | Location                                                                         |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| HTTP Routes/Controllers              | `services/{service}/adapters/http/`                                              |
| HTTP Schemas                         | `services/{service}/adapters/http/schemas/`                                      |
| Business Logic                       | `services/{service}/domain/`                                                     |
| Use Cases                            | `services/{service}/app/`                                                        |
| Application DTOs (service use cases) | `services/{service}/app/dtos/` (keep adapter-specific schemas with the adapters) |
| Repositories                         | `services/{service}/infrastructure/repositories/`                                |
| Migrations                           | `services/{service}/infrastructure/database/migrations/`                         |
| Database Setup                       | `services/{service}/infrastructure/database/`                                    |
| Shared Entities                      | `lib/shared-domain/entities/`                                                    |
| Value Objects                        | `lib/shared-domain/value-objects/`                                               |
| Error Classes                        | `lib/errors/`                                                                    |
| HTTP Utilities                       | `lib/http/`                                                                      |
| Authorization                        | `lib/authz/`                                                                     |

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
- **Routes/Controllers**: `{entity}.route.ts` (e.g., `user.route.ts`)
- **Services**: `{entity}.service.ts` (e.g., `user.service.ts`)
- **Entities**: `{entity}.entity.ts` (e.g., `user.entity.ts`)
- **Repository Interfaces**: `{entity}.repo.interface.ts` (e.g., `user.repo.interface.ts`)
- **Repository Implementations**: `{entity}.repo.pg.ts` (e.g., `user.repo.pg.ts`)
- **Service DTOs**: `{purpose}-{entity}.dto.ts` or `{entity}.dto.ts` (e.g., `create-user.dto.ts`, `user.dto.ts`); adapter-specific schemas stay with their adapters
- **Test files**: `{filename}.spec.ts` (e.g., `user.route.spec.ts`, `user.service.spec.ts`)
- **Schema Definitions**: `{entity}.schema.ts` (e.g., `user.schema.ts`)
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

Services use a `di.ts` file with `fastify-di` pattern:

```typescript
// di.ts
import { FastifyInstance } from 'fastify';

export const registerDependencies = (fastify: FastifyInstance) => {
  fastify.decorate('userRepository', new UserRepository());
  fastify.decorate('userService', new UserService());
};
```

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

- Define interfaces in `domain/`
- Implement in `infrastructure/repositories/`
- Inject into services via DI

```typescript
// domain/repositories/user.repo.interface.ts
export interface IUserRepository {
  findById(id: string): Promise<User | null>;
  save(user: User): Promise<void>;
}

// infrastructure/repositories/user.repo.pg.ts
export class UserRepository implements IUserRepository {
  // Kysely implementation
}
```

### Migrations

- Location: `infrastructure/database/migrations/`
- Format: SQL files with timestamps
- Naming: `YYYYMMDDHHMMSS_description.sql`

## API Patterns

### Fastify Routes with TypeBox

```typescript adapters/schemas/user.schema.ts
const UserRequestSchema = Type.Object({ id: Type.String() });

const UserSchema = Type.Object({
  id: Type.String({ format: 'uuid' }),
  email: Type.String({ format: 'email' }),
  name: Type.String(),
});
```

```typescript
import { Type } from '@sinclair/typebox';
import { FastifyInstance } from 'fastify';
import { SERVICE_NAME } from '@src/service-name';
import {
  describeResource,
  errorResponseSchemas,
  tenantHeaderSchema,
  tenantResolutionMiddleware,
} from '@intterra/http';
import { UserRequestSchema, UserSchema } from '@../schemas/user.schema';

export const registerRoutes = (fastify: FastifyInstance) => {
  fastify.get<{ Params: typeof UserRequestSchema.static }>(
    '/users/:id',
    {
      preHandler: [tenantResolutionMiddleware],
      schema: {
        tags: ['Users'],
        summary: 'Get user by ID',
        description: 'Retrieves a user by their unique identifier.',
        security: [{ bearerAuth: [] }],
        headers: tenantHeaderSchema,
        params: UserRequestSchema,
        response: {
          200: UserSchema,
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
              resource: (req: FastifyRequest): Resource => {
                return describeResource(req, 'user', SERVICE_NAME);
              },
            },
          ],
        },
      },
    },
    async (request, reply) => {
      // Handler logic
      const { id } = request.params;
      const { principal, resolvedTenantId } = request;
    },
  );
};
```

### DTOs

- Location: `app/dtos/` for service-layer use cases only
- Keep inbound adapter request/response schemas alongside their adapters
- Separate request and response types
- Use TypeBox schemas

```typescript
// app/dtos/create-user.dto.ts
import { Type, Static } from '@sinclair/typebox';

export const CreateUserRequestSchema = Type.Object({
  email: Type.String({ format: 'email' }),
  name: Type.String(),
});

export type CreateUserRequest = Static<typeof CreateUserRequestSchema>;
```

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

## Common Mistakes to Avoid

### ❌ Don't Do This:

1. **Don't suggest Jest** - We use Vitest
2. **Don't suggest npm/yarn** - We use pnpm
3. **Don't suggest Express** - We use Fastify
4. **Don't suggest Prisma/TypeORM** - We use Kysely
5. **Don't create `__tests__` folders** - Co-locate test files
6. **Don't use default exports** - Use named exports
7. **Don't put business logic in controllers** - It belongs in `domain/`
8. **Don't write database queries in controllers** - Use repositories
9. **Don't mix layers** - Respect DDD boundaries
10. **Don't skip error handling** - Use custom error classes

### ✅ Do This Instead:

1. Use **Vitest** for all testing needs
2. Use **pnpm** commands exclusively
3. Use **Fastify** patterns and plugins
4. Use **Kysely** for type-safe SQL queries
5. Co-locate tests: `user.service.ts` + `user.service.spec.ts`
6. Use named exports for better refactoring
7. Keep business logic pure in `domain/` layer
8. Access database through repository pattern
9. Follow DDD layer responsibilities strictly
10. Throw appropriate custom errors from `lib/errors/`

## TypeScript Configuration

- **Strict mode enabled**: All strict type checking rules are on
- **Project references**: Services and libs use TS project references
- **Path aliases**: Configured via tsconfig and resolved by `vite-tsconfig-paths`
- **Base config**: `@tsconfig/node22`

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

- `identity-svc` - Authentication and user identity
- `incident-svc` - Incident management
- `public-users` - Public-facing user service

### Shared Packages

- `@intterra/shared-domain` - Domain primitives
- `@intterra/errors` - Error classes
- `@intterra/http` - HTTP utilities
- `@intterra/authz` - Authorization service

### Important Files

- `di.ts` - Dependency injection container per service
- `main.ts` - Service entry point
- `vitest.config.ts` - Test configuration
- `docker-compose.yml` - Local development services

## When Generating Code

1. **Check the layer** - Ensure code goes in the correct DDD layer
2. **Follow naming conventions** - kebab-case files, named exports
3. **Use existing patterns** - Look for similar implementations first
4. **Respect boundaries** - Don't mix layer responsibilities
5. **Type safety** - Leverage TypeScript and Kysely types
6. **Error handling** - Use custom error classes
7. **Testing** - Co-locate tests, use Vitest syntax
8. **Documentation** - Add JSDoc for public APIs
