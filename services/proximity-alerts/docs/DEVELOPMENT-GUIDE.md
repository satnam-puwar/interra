# Proximity-Alerts Development Guide

This guide provides comprehensive instructions for developing and contributing to the Proximity-Alerts service.

## Table of Contents

- [Getting Started](#getting-started)
- [Development Setup](#development-setup)
- [Running Tests](#running-tests)
- [Code Style & Patterns](#code-style--patterns)
- [Adding New Features](#adding-new-features)
- [Architecture Decisions](#architecture-decisions)
- [Troubleshooting](#troubleshooting)

## Getting Started

### Prerequisites

- Node.js 22+
- pnpm (package manager)
- Docker & Docker Compose
- PostgreSQL with PostGIS extension
- Redis
- Azure Event Hub (for integration testing)

### Initial Setup

```bash
# Clone the repository
git clone <repository-url>
cd horizon-platform

# Install dependencies
pnpm install

# Start infrastructure services
docker compose --profile migrations up -d dev-pg-1 dev-pg-1-create-databases
docker compose --profile proximity-alerts up -d dev-redis-1

# Run migrations
docker compose --profile migrations up --build proximity-alerts-migrate
```

## Development Setup

### Local Development

1. **Environment Variables**: Create `.env` file with required variables:
   ```bash
   # Database
   PG_CONNECTION_STRING="postgresql://user:pass@localhost:5432/proximity"
   
   # Redis
   REDIS_URL="redis://localhost:6379"
   
   # Event Hub
   EH_CONN="Endpoint=sb://namespace.servicebus.windows.net/;..."
   EH_LOCATIONS="locations-eh"
   EH_CONSUMER_GROUP="af2-cg"
   
   # Cosmos DB
   COSMOS_ENDPOINT="https://account.documents.azure.com:443/"
   COSMOS_KEY="your-key"
   COSMOS_DB="proximity-db"
   ```

2. **Build Dependencies**: Build the AF2 DI bundle:
   ```bash
   pnpm build:af2-di
   ```

3. **Run Service**: Start the AF2 Location Processor:
   ```bash
   docker compose --profile proximity-alerts up --build proximity-alerts-af2
   ```

### Development Workflow

1. **Create Feature Branch**: `git checkout -b feature/my-feature`
2. **Make Changes**: Follow code style and patterns below
3. **Run Tests**: Ensure all tests pass
4. **Update Tests**: Add tests for new functionality
5. **Update Documentation**: Update relevant docs
6. **Commit**: Follow conventional commit messages
7. **Open PR**: Submit for review

## Running Tests

### Unit Tests

Run all unit tests:
```bash
pnpm --filter @intterra/proximity-alerts test
```

Run tests in watch mode:
```bash
pnpm --filter @intterra/proximity-alerts test:watch
```

Run tests with coverage:
```bash
pnpm --filter @intterra/proximity-alerts test:coverage
```

### Integration Tests

Run integration tests (requires Docker):
```bash
pnpm --filter @intterra/proximity-alerts test:integration
```

Integration tests use Testcontainers to spin up real PostgreSQL and Redis instances.

### Test Structure

Tests are co-located with source files:
- `incident.repository.ts` → `incident.repository.spec.ts`
- `location-processor.service.ts` → `location-processor.service.spec.ts`

## Code Style & Patterns

### File Naming

Use **kebab-case** with **semantic suffixes**:

```bash
# Services
location-processor.service.ts
perimeter-state.service.ts

# Repositories
incident.repository.ts
loi.repository.spec.ts

# Entities
incident.entity.ts
location-of-interest.entity.ts

# Interfaces
incident-service.ts
perimeter-state.interface.ts
```

### Exports

Always use **named exports**:

```typescript
// ✅ CORRECT
export class Incident {}
export interface IIncidentRepository {}
export const PROCESSOR_CONFIG = {};

// ❌ WRONG
export default class Incident {}
```

### UUID Type Handling

Always use `UUID` type internally, `string` at boundaries:

```typescript
// Domain Entity
export class Incident {
  public readonly incidentId: UUID; // ✅ UUID
}

// Event Boundary (from Event Hub)
export interface LocationEvent {
  userId: string; // ✅ string
}

// Repository (inject Kysely)
export class PgIncidentRepository {
  async getById(incidentId: UUID): Promise<Incident | null> {
    // Convert UUID to string for DB query
    const db = await this._client
      .where('incidentId', '=', incidentId.attributes.value)
      .executeTakeFirst();
      
    // Convert string to UUID for entity
    return db ? new UUID(db.incidentId) : null;
  }
}
```

### Type Definitions

Define types **explicitly** (no Omit abuse):

```typescript
// ✅ CORRECT: Explicit interface
export interface CreateIncidentPayload {
  tenantId: UUID;
  name: string;
  description?: string | null;
  location?: string | null;
  radiusMeters: number;
  status: 'active' | 'inactive' | 'resolved';
}

export interface UpdateIncidentPayload {
  failantId?: UUID;
  name?: string;
  description?: string | null;
  // ... all fields explicitly defined
}

// ❌ WRONG: Generic Omit pattern
export type CreateIncidentPayload = Omit<Incident, 'id' | 'createdAt'>;
```

### Query Cleanliness

Extract and validate before building queries:

```typescript
// ✅ CORRECT: Clean, readable query
async update(id: UUID, updates: UpdatePayload): Promise<Entity | null> {
  const updateData: Record<string, unknown> = {
    updatedAt: new Date(),
  };

  // Validate and extract before query
  if (updates.name !== undefined) {
    updateData.name = updates.name;
  }
  if (updates.status !== undefined) {
    updateData.status = updates.status;
  }

  const [updated] = await this._client
    .updateTable('proximity.incidents')
    .set(updateData)
    .where('id', '=', id.attributes.value)
    .returningAll()
    .execute();

  return updated ? this.mapToEntity(updated) : null;
}

// ❌ WRONG: Messy conditional checks in query
const [updated] = await this._client
  .updateTable('proximity.incidents')
  .set(() => ({
    name: updates.name ?? existing.name,
    status: updates.status ?? existing.status
  }))
  .execute();
```

### Error Handling

Use **custom error classes** from `@intterra/errors`:

```typescript
import { NotFoundError, BadValueError, ForbiddenError } from '@intterra/errors';

// ✅ CORRECT
if (!user) throw new NotFoundError('User', userId);
if (!isValid) throw new BadValueError('email', email);

// ❌ WRONG
throw new Error('User not found');
```

Available error classes:
- `NotFoundError` - Resource not found
- `BadValueError` - Invalid input value
- `ValidationError` - Schema validation failure
- `UnauthorizedError` - Authentication required
- `ForbiddenError` - Insufficient permissions
- `UniqueConstraintViolationError` - Database constraint
- `UnprocessableEntityError` - Business rule violation

### Null/Undefined Handling

Always check for null/undefined before operations:

```typescript
// ✅ CORRECT
if (updates.description !== undefined) {
  updateData.description = updates.description ?? null;
}

const result = await repository.getById(id);
if (!result) {
  throw new NotFoundError('Resource', id);
}

// ❌ WRONG
updateData.description = updates.description; // Could crash
```

## Adding New Features

### Step 1: Define Domain Entity

If business logic is needed, create an entity:

```typescript
// domain/entities/my-entity.entity.ts
import { UUID } from '@intterra/shared-domain/value-objects';
import type { CreateMyEntityPayload } from '../interfaces/my-entity-service';

export class MyEntity {
  public readonly id: UUID;
  public readonly name: string;
  
  private constructor(id: UUID, name: string) {
    this.id = id;
    this.name = name;
  }
  
  static fromRepository(data: { id: UUID; name: string }): MyEntity {
    return new MyEntity(data.id, data.name);
  }
  
  static create(payload: CreateMyEntityPayload): MyEntity {
    const id = new UUID();
    return new MyEntity(id, payload.name);
  }
}
```

### Step 2: Define Interface

Create interface in separate file:

```typescript
// domain/interfaces/my-entity-service.ts
import type { UUID } from '@intterra/shared-domain/value-objects';

export interface CreateMyEntityPayload {
  name: string;
  // ... other fields
}

export interface UpdateMyEntityPayload {
  name?: string;
  // ... other fields
}
```

### Step 3: Create Repository Interface

```typescript
// domain/interfaces/index.ts
export interface IMyEntityRepository {
  create(payload: CreateMyEntityPayload): Promise<MyEntity>;
  getById(id: UUID): Promise<MyEntity | null>;
  update(id: UUID, updates: UpdateMyEntityPayload): Promise<MyEntity | null>;
  delete(id: UUID): Promise<boolean>;
}
```

### Step 4: Create DB Schema

Create separate schema file:

```typescript
// infrastructure/database/schemas/my-entity-table.ts
import type { Generated } from 'kysely';

export interface MyEntityTable {
  id: Generated<string>;
  name: string;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
}
```

### Step 5: Update Database Type

Add reference to database type:

```typescript
// infrastructure/database/database.ts
import type { MyEntityTable } from './schemas/my-entity-table';

export interface ProximityDatabase {
  'proximity.my_entity': MyEntityTable;
  // ... other tables
}
```

### Step 6: Create Migration

Create separate migration file:

```sql
-- infrastructure/database/migrations/V20250101.1__create_my_entity_table.sql
CREATE TABLE IF NOT EXISTS proximity.my_entity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Step 7: Implement Repository

```typescript
// infrastructure/repositories/my-entity.repository.ts
export class PgMyEntityRepository implements IMyEntityRepository {
  private readonly _client: Kysely<ProximityDatabase>;

  constructor(client: Kysely<ProximityDatabase>) {
    this._client = client;
  }

  async create(payload: CreateMyEntityPayload): Promise<MyEntity> {
    const values = {
      name: payload.name,
    };

    const [created] = await this._client
      .insertInto('proximity.my_entity')
      .values(values)
      .returningAll()
      .execute();

    return this.mapToEntity(created);
  }

  async getById(id: UUID): Promise<MyEntity | null> {
    const row = await this._client
      .selectFrom('proximity.my_entity')
      .where('id', '=', id.attributes.value)
      .selectAll()
      .executeTakeFirst();

    return row ? this.mapToEntity(row) : null;
  }

  private mapToEntity(row: Selectable<...>): MyEntity {
    return MyEntity.fromRepository({
      id: new UUID(row.id),
      name: row.name,
    });
  }
}
```

### Step 8: Register in DI Container

Add to dependency injection container:

```typescript
// app/di.ts
const myEntityRepository = new PgMyEntityRepository(db);

return {
  // ... existing dependencies
  myEntityRepository,
};
```

### Step 9: Write Tests

Create spec file co-located with source:

```typescript
// infrastructure/repositories/my-entity.repository.spec.ts
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PostgreSQLContainer } from '@testcontainers/postgresql';

describe('PgMyEntityRepository', () => {
  let container: StartedPostgreSQLContainer;

  beforeAll(async () => {
    container = await new PostgreSQLContainer().start();
  });

  afterAll(async () => {
    await container.stop();
  });

  it('should create entity', async () => {
    // Test implementation
  });
});
```

## Architecture Decisions

### When to Use Entities

Use entities when you need:
- Business logic methods (`isActive()`, `update()`, etc.)
- Complex state management
- Domain validation rules
- Full CRUD operations

Consider direct queries when:
- Simple read-only operations
- Performance-critical queries
- No business logic needed

### Service Orchestration

Application services orchestrate multiple services:
- ✅ Allowed: App services call multiple services for use cases
- ❌ Not allowed: Domain services calling other domain services

### Test Strategy

- **Unit tests**: Fast, isolated, use mocks for external dependencies
- **Integration tests**: Use Testcontainers for real database testing
- **Co-locate tests**: Keep spec files next to source files

## Troubleshooting

### Common Issues

**Database Connection Issues**:
```bash
# Check if database is running
docker ps | grep postgres

# Check connection string
echo $PG_CONNECTION_STRING
```

**Redis Connection Issues**:
```bash
# Check Redis
redis-cli -u $REDIS_URL ping
```

**Migration Issues**:
```bash
# Re-run migrations
docker compose --profile migrations up --build proximity-alerts-migrate
```

**Type Errors**:
- Ensure UUID types are used correctly
- Check conversions at boundaries
- Verify null/undefined handling

### Debugging

**Enable Debug Logging**:
```bash
export LOG_LEVEL=debug
```

**Check Service Logs**:
```bash
docker compose logs -f proximity-alerts-af2
```

**Query Database Directly**:
```bash
psql $PG_CONNECTION_STRING -c "SELECT * FROM proximity.incidents LIMIT 5;"
```

## References

- [Architecture Guide](ARCHITECTURE.md) - Detailed architectural patterns
- [Standards Compliance](STANDARDS-COMPLIANCE.md) - Project standards
- [AF2 Features](AF2-FEATURES.md) - Service capabilities

