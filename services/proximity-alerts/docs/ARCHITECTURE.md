# Proximity-Alerts Service Architecture

## Overview

The Proximity-Alerts service implements a **Domain-Driven Design (DDD)** architecture with clean layer separation, strict type safety, and comprehensive test coverage. This document describes the architectural patterns and design decisions used throughout the service.

## Layer Structure

The service follows a four-layer DDD architecture:

```
services/proximity-alerts/
├── domain/          # Business logic, entities, interfaces
├── app/             # Application services, orchestration
├── adapters/        # External adapters (Azure Functions)
└── infrastructure/  # Repositories, database, migrations
```

### Domain Layer (`domain/`)

**Purpose**: Pure business logic with no framework dependencies.

**Contains**:
- **Entities**: `incident.entity.ts`, `location-of-interest.entity.ts`, `reverse-geofence-index.entity.ts`
- **Interfaces**: Repository and service interfaces (`domain/interfaces/`)
- **Types**: Type definitions for events, jobs, and cross-cutting concerns
- **Value Objects**: Not used in this service (defined in `@intterra/shared-domain`)

**Key Characteristics**:
- ✅ No imports from Fastify, Kysely, or any infrastructure
- ✅ Business logic only (e.g., `isActive()`, `isWithinEffectiveRadius()`)
- ✅ All IDs use `UUID` type (never strings)
- ✅ Repository interfaces only (implementations are in infrastructure)

**Example Entity**:
```typescript
export class Incident {
  public readonly incidentId: UUID;
  public readonly tenantId: UUID;
  
  isActive(): boolean {
    if (this.status !== 'active') return false;
    if (this.endedAt == null) return true;
    return this.endedAt > new Date();
  }
}
```

### Application Layer (`app/`)

**Purpose**: Orchestration of domain services and use cases.

**Contains**:
- **Services**: `location-processor.service.ts`, `perimeter-state.service.ts`, `notification-queue.service.ts`
- **DI Container**: `di.ts` with dependency injection setup
- **Utilities**: Helper functions for event processing

**Key Characteristics**:
- ✅ Orchestrates multiple services to fulfill use cases
- ✅ Can call repositories and multiple services
- ✅ Uses dependency injection for all dependencies
- ✅ Handles transactions and coordination logic

**Orchestration Pattern**:
```typescript
// LocationProcessorService orchestrates multiple services
const nearbyIncidents = await incidentPerimeterService.findIncidentsWithinPerimeter(...);
const transitions = await perimeterStateService.checkPerimeterTransition(...);
await notificationQueueService.enqueueTransitions(queueItems);
```

### Adapters Layer (`adapters/`)

**Purpose**: External interface implementations.

**Contains**:
- **Azure Functions**: Event Hub trigger handler (`af2-location-processor/`)
- ⚠️ **No HTTP routes**: This is an event-driven service (intentional design)

**Key Characteristics**:
- ✅ Thin layer that delegates to application services
- ✅ Event boundary type conversions (string → UUID)
- ✅ Input validation and transformation
- ✅ No business logic

**Event Handling**:
```typescript
// Event boundary: IDs arrive as strings
interface LocationEvent {
  userId: string; // String UUID at boundary
  lat: number;
  lon: number;
}

// Convert to UUID before processing
const userUUID = createUUIDFromEventData(event.userId);
```

### Infrastructure Layer (`infrastructure/`)

**Purpose**: Data persistence and external service integrations.

**Contains**:
- **Repositories**: PostgreSQL implementations of domain interfaces
- **Database**: Kysely schemas, migrations, queries
- **External Services**: Redis, Cosmos DB clients

**Key Characteristics**:
- ✅ Implements domain repository interfaces
- ✅ Uses Kysely for type-safe database queries
- ✅ All DB operations return domain entities (not raw DB rows)
- ✅ Handles complex queries and spatial operations

## Type Safety Architecture

### UUID Type Handling

The service maintains strict type safety for IDs throughout the architecture:

| Layer | ID Type | Purpose |
|-------|---------|---------|
| Domain Entities | `UUID` | Business logic and type safety |
| Application Services | `UUID` | Internal processing |
| Infrastructure Repositories | `UUID` | Repository method signatures |
| Database Schemas | `string` | PostgreSQL storage |
| Event Boundaries | `string` | External API contracts |
| HTTP Responses | `string` | API serialization |

**Conversion Pattern**:
```typescript
// Event boundary → Domain
const userUUID = createUUIDFromEventData(event.userId); // string → UUID

// Domain → Database
const userIdValue = userUUID.attributes.value; // UUID → string

// Database → Domain
const userUUID = new UUID(dbRow.userId); // string → UUID
```

### Type Safety Excellence

**Zero `any` in Production Code**:
- ✅ All production code is fully typed
- ✅ `any` usage is limited to test files for invalid input testing
- ✅ Proper null/undefined checks before operations
- ✅ Type guards for runtime validation

**Helper Functions**:
```typescript
// domain/types/kysely.ts
export class QueryResultMapper {
  static extractField<T, K extends string>(
    result: T,
    fieldName: K
  ): ExtractFieldValue<T, K> | undefined;
}
```

## Repository Pattern

### Interface Definition (Domain)

Repository interfaces are defined in `domain/interfaces/`:

```typescript
export interface IIncidentRepository {
  create(incident: CreateIncidentPayload): Promise<Incident>;
  getById(incidentId: UUID): Promise<Incident | null>;
  update(incidentId: UUID, updates: UpdateIncidentPayload): Promise<Incident | null>;
}
```

### Implementation (Infrastructure)

Repository implementations use Kysely and return domain entities:

```typescript
export class PgIncidentRepository implements IIncidentRepository {
  constructor(private db: Kysely<ProximityDatabase>) {}
  
  async getById(incidentId: UUID): Promise<Incident | null> {
    const row = await this.db
      .selectFrom('proximity.incidents')
      .where('incidentId', '=', incidentId.attributes.value)
      .selectAll()
      .executeTakeFirst();
      
    return row ? this.mapToIncident(row) : null;
  }
  
  private static mapToIncident(row: Selectable<...>): Incident {
    return Incident.fromRepository({
      incidentId: new UUID(row.incidentId),
      tenantId: new UUID(row.tenantId),
      // ... map all fields
    });
  }
}
```

### Various of Schema Organization

✅ Each table has its own schema file in `infrastructure/database/schemas/`:
- `incidents-table.ts`
- `locations-of-interest-table.ts`
- `reverse-geofence-index-table.ts`
- `user-perimeter-state-table.ts`

✅ `database.ts` only contains type references, not schema definitions.

## Entity Usage Guidelines

Entities are used when business logic is needed:

### Use Entities When:
- ✅ Business logic methods required (`isActive()`, `update()`, etc.)
- ✅ Complex state management
- ✅ Domain validation rules
- ✅ Full CRUD operations needed

### Example:
```typescript
// Entity with business logic
export class Incident {
  isActive(): boolean {
    if (this.status !== 'active') return false;
    if (this.endedAt == null) return true;
    return this.endedAt > new Date();
  }
  
  update(payload: UpdateIncidentPayload): Incident {
    // Business logic for updating
    return new Incident(...);
  }
}
```

### Consider Direct Queries When:
- ⚠️ Simple read-only queries
- ⚠️ No business logic needed
- ⚠️ Performance-critical operations

## Service Orchestration Pattern

### Application Services

Application services orchestrate domain logic:

```typescript
export class LocationProcessorService implements ILocationProcessorService {
  constructor(
    private incidentPerimeterService: IIncidentPerimeterService,
    private perimeterStateService: IPerimeterStateService,
    private notificationQueueService: INotificationQueueService
  ) {}
  
  async processLocationEvent(event: LocationEvent): Promise<void> {
    // Orchestrate multiple services
    const nearbyIncidents = await this.incidentPerimeterService.findIncidentsWithinPerimeter(...);
    const transitions = await this.perimeterStateService.checkPerimeterTransition(...);
    await this.notificationQueueService.enqueueTransitions(queueItems);
  }
}
```

### Service-to-Service Calls

⚠️ **Note**: Application services may call multiple services for orchestration purposes. This is intentional for the application layer, not domain-to-domain service calls.

## Event-Driven Architecture

### Event Types

Events at boundaries use string IDs:

```typescript
// domain/types/events.ts
export interface LocationEvent {
  userId: string; // String UUID at boundary
  lat: number;
  lon: number;
  timestamp?: number;
}
```

### Event Processing

Events are converted to domain types immediately:

```typescript
// app/utils/event-helpers.ts
export function createUUIDFromEventData(data: EventDataValue): UUID | null {
  try {
    const value = extractEventDataValue(data);
    if (!value) return null;
    return new UUID(value);
  } catch {
    return null;
  }
}
```

## Test Architecture

### Test Organization

✅ **Co-located tests**: All spec files live next to source files
- `incident.repository.ts` → `incident.repository.spec.ts`
- `location-processor.service.ts` → `location-processor.service.spec.ts`

✅ **Integration tests**: Use Testcontainers for real database testing

✅ **Test coverage**: All major services, repositories, and entities have tests

### Proper `any` Usage in Tests

```typescript
// CORRECT: Using `as any` in tests to test validation logic
const bad = { status: 123 } as any;
const result = validateIncidentEvent(bad);
expect(result.isValid).toBe(false);
```

## Dependency Injection

### DI Container Pattern

All dependencies are injected through constructor:

```typescript
// app/di.ts
export async function createProximityAlertsContainer(): Promise<ProximityAlertsDIContainer> {
  const incidentRepository = new PgIncidentRepository(db);
  const incidentPerimeterService = new IncidentPerimeterService(incidentRepository);
  
  return {
    incidentRepository,
    incidentPerimeterService,
    // ... all dependencies
  };
}
```

### Type-Safe Container

Container interface provides type safety:

```typescript
export interface ProximityAlertsDIContainer {
  db: Kysely<ProximityDatabase>;
  incidentRepository: IIncidentRepository;
  incidentPerimeterService: IIncidentPerimeterService;
  // ... all service interfaces
}
```

## Database Integration

### Kysely Usage

Type-safe queries with automatic camelCase conversion:

```typescript
const db = new Kysely<ProximityDatabase>({
  dialect: new PostgresDialect({ pool }),
  plugins: [new CamelCasePlugin()],
});
```

### Spatial Queries

PostGIS spatial functions for geographic operations:

```typescript
const rows = await db
  .selectFrom('proximity.incidents as i')
  .select(eb => [
    sql<number>`ST_Distance(i.location, ST_GeogFromText(${pointWkt}))`.as('distanceMeters')
  ])
  .where(sql<boolean>`ST_DWithin(i.location, ST_GeogFromText(${pointWkt}), ${radiusMeters})`)
  .execute();
```

## Best Practices Summary

### ✅ DO:

1. **Use UUID types** in domain, app, and infrastructure layers
2. **Convert at boundaries** (string ↔ UUID)
3. **Extract values before queries** (clean query structure)
4. **Use entities** when business logic is needed
5. **Orchestrate in app layer** (application services)
6. **Test with real databases** (Testcontainers)
7. **Co-locate tests** with source files
8. **Inject dependencies** through constructor
9. **Define types explicitly** (no generic Omit patterns)
10. **Handle null/undefined** before operations

### ❌ DON'T:

1. **Don't use `any`** in production code
2. **Don't mix string/UUID** IDs inappropriately
3. **Don't put schemas** in `database.ts`
4. **Don't skip null checks** in queries
5. **Don't call domain services** from other domain services
6. **Don't add business logic** to repositories or adapters
7. **Don't use Omit** to create multiple types from a base
8. **Don't skip tests** for new features

## Further Reading

- [Standards Compliance](STANDARDS-COMPLIANCE.md) - Project standards and best practices
- [Development Guide](DEVELOPMENT-GUIDE.md) - How to add features and contribute
- [AF2 Features](AF2-FEATURES.md) - Service capabilities and business logic

